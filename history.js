'use strict';
/*
 * Verlauf: verdichtet alle Abfragen einer Minute zu einer Zeile und legt sie pro Tag ab.
 *
 *   <dir>/JJJJ-MM-TT.ndjson      laufender Tag (jede abgeschlossene Minute wird sofort angehängt)
 *   <dir>/JJJJ-MM-TT.ndjson.gz   abgeschlossener Tag (am Tageswechsel komprimiert, .tmp → umbenennen)
 *
 * Eine Zeile: { "t": <Minutenbeginn ms>, "n": <Abfragen>, "v": {key: Wert}, "lo": {key: Min}, "hi": {key: Max}, "s": [Schaltwerte] }
 *   Zahlen      → Mittelwert in v, zusätzlich Min/Max in lo/hi
 *   Schaltwerte → Anteil „an“ in der Minute (0–1) in v
 *   Texte       → letzter Wert in v
 *   Zähler      → letzter Wert in v (Energie, Starts, Laufzeiten)
 * Tage richten sich nach der lokalen Zeit des Prozesses (TZ).
 */
const zlib = require('zlib');

const COUNTER = /(energy|nrg|starts|minutes|runtime|uptime|workmin|worktime|metere)/i;
const pad = (n) => String(n).padStart(2, '0');
function dayOf(ts) { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function dayStart(day) { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).getTime(); }
function nextDay(day) { const [y, m, d] = day.split('-').map(Number); return dayOf(new Date(y, m - 1, d + 1, 12).getTime()); }
/** ISO 8601 mit Zeitzonen-Versatz der lokalen Zeit, z. B. 2026-12-21T02:05:00+01:00 */
function isoLocal(ts) {
  const d = new Date(ts), off = -d.getTimezoneOffset(), s = off >= 0 ? '+' : '-', a = Math.abs(off);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${s}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}
const isCounter = (k) => COUNTER.test(k.split('.').pop());
const r4 = (x) => Math.round(x * 1e4) / 1e4;

/** days: Aufbewahrung in Tagen, 0 = unbegrenzt; onLine(zeile): jede abgeschlossene Minute */
function createHistory({ dir, days, enabled, onLine, log, fs, path }) {
  let acc = null;              // laufende Minute
  let curDay = null;
  if (enabled) {
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { log(`Verlauf: Ordner ${dir} nicht anlegbar (${e.code || e.message})`); }
  }

  /* --------------------------------------------------------- Schreiben */
  function flush() {
    if (!acc || !acc.n) { acc = null; return; }
    const line = { t: acc.t, n: acc.n, v: {}, lo: {}, hi: {}, s: [] };
    for (const [k, a] of Object.entries(acc.k)) {
      if (a.type === 'num') {
        if (!a.c) continue;
        line.v[k] = r4(a.sum / a.c);
        if (!isCounter(k)) { line.lo[k] = a.min; line.hi[k] = a.max; }
      } else if (a.type === 'cnt') line.v[k] = a.last;
      else if (a.type === 'bool') { line.v[k] = r4(a.on / a.c); line.s.push(k); }
      else line.v[k] = a.last;
    }
    if (!line.s.length) delete line.s;
    if (!Object.keys(line.lo).length) delete line.lo;
    if (!Object.keys(line.hi).length) delete line.hi;
    const day = dayOf(acc.t);
    acc = null;
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(path.join(dir, `${day}.ndjson`), JSON.stringify(line) + '\n');
    } catch (e) { log(`Verlauf konnte nicht geschrieben werden: ${e.code || e.message}`); }
    if (onLine) onLine(line);
  }

  // abgeschlossene Tage komprimieren und alte Dateien löschen
  function housekeeping() {
    let files = [];
    try { files = fs.readdirSync(dir); } catch (_) { return; }
    const today = dayOf(Date.now());
    for (const f of files) {
      const m = /^(\d{4}-\d{2}-\d{2})\.ndjson$/.exec(f);
      if (!m || m[1] >= today) continue;
      try {
        const src = path.join(dir, f), gz = path.join(dir, `${m[1]}.ndjson.gz`);
        let buf = fs.readFileSync(src);
        // falls bereits eine .gz existiert (z. B. nach Absturz während des Abschlusses) zusammenführen
        if (fs.existsSync(gz)) buf = Buffer.concat([zlib.gunzipSync(fs.readFileSync(gz)), buf]);
        fs.writeFileSync(gz + '.tmp', zlib.gzipSync(buf, { level: 9 }));
        fs.renameSync(gz + '.tmp', gz);
        fs.unlinkSync(src);
        log(`Verlauf ${m[1]} abgeschlossen (${Math.round(buf.length / 1024)} kB → komprimiert).`);
      } catch (e) { log(`Verlauf ${m[1]} konnte nicht abgeschlossen werden: ${e.code || e.message}`); }
    }
    if (!days) return;
    const limit = dayOf(Date.now() - days * 86400000);
    for (const f of files) {
      const m = /^(\d{4}-\d{2}-\d{2})\.ndjson(\.gz)?$/.exec(f);
      if (m && m[1] < limit) { try { fs.unlinkSync(path.join(dir, f)); log(`Verlauf ${m[1]} gelöscht (älter als ${days} Tage).`); } catch (_) {} }
    }
  }
  if (enabled) housekeeping();

  /** sample: flaches Objekt key -> Wert (Zahl, Boolean, Text oder null) */
  function record(sample, ts) {
    if (!enabled) return;
    const minute = Math.floor(ts / 60000) * 60000;
    if (acc && acc.t !== minute) flush();
    const day = dayOf(minute);
    if (curDay && day !== curDay) housekeeping();
    curDay = day;
    if (!acc) acc = { t: minute, n: 0, k: {} };
    acc.n++;
    for (const [k, x] of Object.entries(sample)) {
      if (x === null || x === undefined || x === '') continue;
      let a = acc.k[k];
      if (typeof x === 'boolean') {
        if (!a) a = acc.k[k] = { type: 'bool', on: 0, c: 0 };
        if (a.type === 'bool') { a.c++; if (x) a.on++; }
      } else if (typeof x === 'number' && Number.isFinite(x)) {
        if (!a) a = acc.k[k] = { type: isCounter(k) ? 'cnt' : 'num', sum: 0, c: 0, min: x, max: x, last: x };
        if (a.type === 'num') { a.sum += x; a.c++; if (x < a.min) a.min = x; if (x > a.max) a.max = x; }
        else if (a.type === 'cnt') a.last = x;
      } else if (typeof x === 'string') {
        if (!a) a = acc.k[k] = { type: 'str' };
        a.last = x;
      }
    }
  }

  /* ------------------------------------------------------------ Lesen */
  function listDays() {
    let files = [];
    try { files = fs.readdirSync(dir); } catch (_) { return []; }
    const s = new Set();
    for (const f of files) { const m = /^(\d{4}-\d{2}-\d{2})\.ndjson(\.gz)?$/.exec(f); if (m) s.add(m[1]); }
    return [...s].sort();
  }
  /** alle Minutenzeilen eines Tages (inkl. der laufenden Minute, wenn heute) */
  function readDay(day) {
    const out = [];
    const parse = (txt) => { for (const l of txt.split('\n')) { if (!l) continue; try { out.push(JSON.parse(l)); } catch (_) {} } };
    try { parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, `${day}.ndjson.gz`))).toString('utf8')); } catch (_) {}
    try { parse(fs.readFileSync(path.join(dir, `${day}.ndjson`), 'utf8')); } catch (_) {}
    out.sort((a, b) => a.t - b.t);
    return out;
  }
  function dayMtime(day) {
    let m = 0;
    for (const f of [`${day}.ndjson.gz`, `${day}.ndjson`]) { try { m = Math.max(m, fs.statSync(path.join(dir, f)).mtimeMs); } catch (_) {} }
    return m;
  }

  /**
   * Fasst Minutenzeilen zu einem Raster von step Sekunden zusammen.
   * Rückgabe: Array von { t, n, v, lo, hi } wie die Minutenzeilen (Mittel gewichtet nach Abfragen).
   */
  function bucket(rows, step) {
    if (step <= 60) return rows;
    const ms = step * 1000, out = [];
    let b = null;
    const fin = () => {
      if (!b) return;
      const r = { t: b.t, n: b.n, v: {}, lo: {}, hi: {}, s: [...b.s] };
      for (const [k, a] of Object.entries(b.k)) {
        if (a.type === 'num') { r.v[k] = r4(a.sum / a.w); if (a.lo != null) { r.lo[k] = a.lo; r.hi[k] = a.hi; } }
        else r.v[k] = a.last;
      }
      out.push(r); b = null;
    };
    for (const row of rows) {
      const t = Math.floor(row.t / ms) * ms;
      if (b && b.t !== t) fin();
      if (!b) b = { t, n: 0, k: {}, s: new Set() };
      b.n += row.n || 1;
      for (const k of row.s || []) b.s.add(k);
      const w = row.n || 1;
      for (const [k, x] of Object.entries(row.v || {})) {
        let a = b.k[k];
        if (typeof x === 'number' && !isCounter(k)) {
          if (!a) a = b.k[k] = { type: 'num', sum: 0, w: 0, lo: null, hi: null };
          a.sum += x * w; a.w += w;
          const lo = row.lo && row.lo[k], hi = row.hi && row.hi[k];
          if (lo != null) { a.lo = a.lo == null ? lo : Math.min(a.lo, lo); a.hi = a.hi == null ? hi : Math.max(a.hi, hi); }
        } else {
          if (!a) a = b.k[k] = { type: 'last' };
          a.last = x;
        }
      }
    }
    fin();
    return out;
  }

  /** Zeilen eines Zeitraums [from, to) als Raster; keys optional als Filter */
  function query(fromTs, toTs, step, keys) {
    const rows = [];
    for (let day = dayOf(fromTs); dayStart(day) < toTs; day = nextDay(day)) {
      for (const r of readDay(day)) if (r.t >= fromTs && r.t < toTs) rows.push(r);
    }
    if (acc && acc.t >= fromTs && acc.t < toTs && acc.n) rows.push(currentRow());
    let out = bucket(rows, step);
    if (keys && keys.length) {
      const ks = new Set(keys);
      out = out.map((r) => ({ t: r.t, n: r.n, v: pickKeys(r.v, ks), lo: pickKeys(r.lo, ks), hi: pickKeys(r.hi, ks) }));
    }
    return out;
  }
  const pickKeys = (o, ks) => { const r = {}; for (const k of Object.keys(o || {})) if (ks.has(k)) r[k] = o[k]; return r; };
  function currentRow() {
    const r = { t: acc.t, n: acc.n, v: {}, lo: {}, hi: {}, s: [] };
    for (const [k, a] of Object.entries(acc.k)) {
      if (a.type === 'num' && a.c) { r.v[k] = r4(a.sum / a.c); r.lo[k] = a.min; r.hi[k] = a.max; }
      else if (a.type === 'bool' && a.c) { r.v[k] = r4(a.on / a.c); r.s.push(k); }
      else if (a.last !== undefined) r.v[k] = a.last;
    }
    return r;
  }

  /** Minutenzeilen eines Tages im Zeitraum, inkl. laufender Minute */
  function rowsOfDay(day, fromTs, toTs) {
    const rows = readDay(day).filter((r) => r.t >= fromTs && r.t < toTs);
    if (acc && acc.n && dayOf(acc.t) === day && acc.t >= fromTs && acc.t < toTs) rows.push(currentRow());
    return rows;
  }
  return { record, flush, housekeeping, listDays, readDay, rowsOfDay, dayMtime, bucket, query, enabled, dir };
}

module.exports = { createHistory, dayOf, dayStart, nextDay, isoLocal, isCounter };
