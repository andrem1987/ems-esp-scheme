'use strict';
/*
 * Stundenwerte: Für jeden abgeschlossenen Tag wird der Minutenverlauf einmal zu 24 Zeilen verdichtet und in
 * history/stunden/JJJJ-MM-TT.json.gz abgelegt. Damit bleiben Diagramme und Auswertungen über Jahre schnell.
 * Zusätzliche Werte „lauf.*“: nur Minuten, in denen der Verdichter seit mindestens 5 Minuten läuft.
 */
const zlib = require('zlib');
const { dayOf, dayStart, nextDay, isCounter } = require('./history');

const VERSION = 1;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const pause = () => new Promise((r) => setImmediate(r));

function derive(rows) {
  let on = 0;
  for (const r of rows) {
    const v = r.v || {}, c = v.hpCompressor ?? v.burner;
    on = c != null && c >= 0.99 ? on + 1 : 0;
    if (on < 6) continue;
    for (const k of ['brineIn', 'brineOut']) if (isNum(v[k])) v['lauf.' + k] = v[k];
    if (!(v.dhwOn > 0)) for (const k of ['flowTemp', 'returnTemp', 'flowSet']) if (isNum(v[k])) v['lauf.' + k] = v[k];
  }
  return rows;
}

function createHours({ history, fs, path, log }) {
  const dir = path.join(history.dir, 'stunden');
  const dayRows = new Map();                            // Tag → eine Zeile (für lange Zeiträume)
  let live = null;                                      // laufender Tag, 60 s zwischengespeichert

  function hoursOf(day) {
    const today = dayOf(Date.now());
    if (day >= today) {
      if (live && live.day === day && Date.now() - live.ts < 60000) return live.rows;
      const rows = history.bucket(derive(history.rowsOfDay(day, dayStart(day), dayStart(nextDay(day)))), 3600);
      live = { day, ts: Date.now(), rows };
      return rows;
    }
    const mt = history.dayMtime(day), file = path.join(dir, `${day}.json.gz`);
    try {
      const c = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)));
      if (c.version === VERSION && c.mtime === mt) return c.rows;
    } catch (_) {}
    const src = history.readDay(day);
    if (!src.length) return [];
    const rows = history.bucket(derive(src), 3600);
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file + '.tmp', zlib.gzipSync(JSON.stringify({ version: VERSION, mtime: mt, rows })));
      fs.renameSync(file + '.tmp', file);
    } catch (e) { log(`Stundenwerte ${day} konnten nicht gespeichert werden: ${e.code || e.message}`); }
    return rows;
  }
  function dayRow(day) {
    const past = day < dayOf(Date.now()), mt = past ? history.dayMtime(day) : 0, c = dayRows.get(day);
    if (past && c && c.mt === mt) return c.row;
    const rows = hoursOf(day).map((r) => ({ ...r, t: 0 }));
    const row = rows.length ? history.bucket(rows, 3600)[0] : null;
    if (row) row.t = dayStart(day) + 43200000;
    if (past) dayRows.set(day, { mt, row });
    return row;
  }
  /** Stundenzeilen in [from, to); gibt zwischendurch die Kontrolle ab */
  async function range(from, to) {
    const out = [], avail = new Set(history.listDays());
    let n = 0;
    for (let d = dayOf(from); dayStart(d) < to; d = nextDay(d)) {
      if (!avail.has(d)) continue;
      for (const r of hoursOf(d)) if (r.t >= from && r.t < to) out.push(r);
      if (++n % 3 === 0) await pause();
    }
    return out;
  }
  /** Daten für Diagramme; das Raster richtet sich nach dem Zeitraum */
  async function chart(from, to, keys) {
    const span = (to - from) / 86400000, ks = new Set(keys);
    const step = span <= 1.6 ? 120 : span <= 4 ? 300 : span <= 10.5 ? 900 : span <= 93 ? 3600 : 86400;
    let rows = [];
    if (step < 3600) {
      const avail = new Set(history.listDays());
      for (let d = dayOf(from); dayStart(d) < to; d = nextDay(d)) {
        if (!avail.has(d)) continue;
        rows.push(...history.bucket(derive(history.rowsOfDay(d, from, to)), step));
        await pause();
      }
    } else if (step === 3600) rows = await range(from, to);
    else {
      let n = 0;
      for (const d of history.listDays()) {
        if (dayStart(d) < from || dayStart(d) >= to) continue;
        const r = dayRow(d); if (r) rows.push(r);
        if (++n % 5 === 0) await pause();
      }
    }
    const pick = (o, k) => (o && isNum(o[k]) ? Math.round(o[k] * 1000) / 1000 : null);
    const list = [...ks];
    return { from, to, step, t: rows.map((r) => r.t + (step < 86400 ? step * 500 : 0)),
      v: Object.fromEntries(list.map((k) => [k, rows.map((r) => pick(r.v, k))])),
      min: Object.fromEntries(list.map((k) => [k, rows.map((r) => pick(r.lo, k))])),
      max: Object.fromEntries(list.map((k) => [k, rows.map((r) => pick(r.hi, k))])) };
  }
  /** auswählbare Werte: Zahlen und Schaltwerte der letzten Tage, keine Zähler */
  function keys() {
    const num = new Set(), sw = new Set();
    for (const d of history.listDays().slice(-2)) for (const r of hoursOf(d)) {
      for (const k of r.s || []) sw.add(k);
      for (const [k, x] of Object.entries(r.v)) if (isNum(x) && !isCounter(k)) num.add(k);
    }
    return { num: [...num], sw };
  }
  /** fehlende Stundenwerte vergangener Tage nach und nach anlegen */
  async function backfill() {
    const today = dayOf(Date.now());
    let have = new Set();
    try { have = new Set(fs.readdirSync(dir).map((f) => f.slice(0, 10))); } catch (_) {}
    let n = 0;
    for (const d of history.listDays()) {
      if (d >= today || have.has(d)) continue;
      hoursOf(d); n++;
      await new Promise((r) => setTimeout(r, 200));
    }
    if (n) log(`Stundenwerte für ${n} Tag(e) angelegt.`);
  }
  return { hoursOf, dayRow, range, chart, keys, backfill };
}
module.exports = { createHours, isNum };
