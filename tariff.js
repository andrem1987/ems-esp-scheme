'use strict';
/*
 * Strompreise und Stromkosten der Wärmepumpe.
 *   fest           ein Arbeitspreis
 *   tibber/monat   Monats-Durchschnitt (ohne Smart Meter). Reihenfolge je Monat: eingetragener Rechnungspreis →
 *                  Monatsabrechnung aus der Tibber-API → Mittel der Stundenpreise, korrigiert um die Abweichung,
 *                  die frühere Rechnungen zum Mittel hatten. In den ersten 7 Tagen des laufenden Monats gilt statt des
 *                  Mittels der Preis des Vormonats, weil wenige Tage (etwa Feiertage) stark abweichen können
 *   tibber/stunde  Verbrauch je Stunde × Stundenpreis; viertelstunde: Mittel der vier Viertelstundenpreise
 * Preise liegen dauerhaft in config/preise/JJJJ-MM.json: { "<Stundenbeginn ms>": €/kWh }.
 */
const { dayOf, dayStart, nextDay } = require('./history');
const API = 'https://api.tibber.com/v1-beta/gql';
const HOUR = 3600000;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const monthOf = (ts) => dayOf(ts).slice(0, 7);
const START_TAGE = 7;                                   // so lange gilt am Monatsanfang der Preis des Vormonats
const prevMonth = (m) => { const [y, mo] = m.split('-').map(Number); return mo > 1 ? `${y}-${String(mo - 1).padStart(2, '0')}` : `${y - 1}-12`; };
const r4 = (x) => (x == null ? null : Math.round(x * 1e4) / 1e4);
const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);

function createTariff({ dir, config, hours, analysis, history, env, fs, path, log }) {
  const months = new Map();                             // 'JJJJ-MM' → { ts: €/kWh }
  const api = env.TIBBER_API_URL || API;
  let billed = {}, status = { ok: null, ts: null, error: null, home: null, homes: [] }, timer = null, running = false, again = false;
  const billedFile = path.join(dir, 'abrechnung.json');
  try { billed = JSON.parse(fs.readFileSync(billedFile, 'utf8')) || {}; } catch (_) {}

  function month(m) {
    if (!months.has(m)) { let o = {}; try { o = JSON.parse(fs.readFileSync(path.join(dir, `${m}.json`), 'utf8')) || {}; } catch (_) {} months.set(m, o); }
    return months.get(m);
  }
  function write(file, data) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(data)); fs.renameSync(file + '.tmp', file);
  }
  /** nodes: [{ startsAt, total }], Viertelstunden werden zum Stundenmittel */
  function store(nodes) {
    const by = new Map();
    for (const n of nodes) {
      const t = Date.parse(n && n.startsAt);
      if (!Number.isFinite(t) || !isNum(n.total)) continue;
      const h = Math.floor(t / HOUR) * HOUR;
      if (!by.has(h)) by.set(h, []); by.get(h).push(n.total);
    }
    const dirty = new Set(), fresh = [];
    for (const [h, a] of by) {
      const m = monthOf(h), p = r4(a.reduce((s, x) => s + x, 0) / a.length), o = month(m);
      if (o[h] !== p) { o[h] = p; dirty.add(m); fresh.push([h, p]); }
    }
    for (const m of dirty) write(path.join(dir, `${m}.json`), month(m));
    return fresh.length;
  }
  async function gql(query, token = config.token()) {
    const res = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, 'User-Agent': 'ems-esp-scheme' },
      body: JSON.stringify({ query }), signal: AbortSignal.timeout(20000) });
    let j = null; try { j = await res.json(); } catch (_) {}
    if (res.status === 401 || res.status === 403 || (j && j.errors && j.errors.some((e) => /UNAUTHENTICATED|invalid token|not.*authenticated/i.test(`${e.extensions && e.extensions.code} ${e.message}`)))) throw new Error('Token wird von Tibber nicht akzeptiert');
    if (res.status === 429) throw new Error('Tibber: zu viele Anfragen, neuer Versuch später');
    if (j && j.errors && j.errors.length) throw new Error('Tibber: ' + String(j.errors[0].message).slice(0, 160));
    if (!res.ok || !j) throw new Error(`Tibber antwortet mit HTTP ${res.status}`);
    return j.data;
  }
  async function loadHomes(token) {
    const d = await gql('{ viewer { homes { id appNickname address { address1 } currentSubscription { status } } } }', token);
    return ((d.viewer && d.viewer.homes) || []).map((h) => ({ id: String(h.id), name: h.appNickname || (h.address && h.address.address1) || 'Zuhause', aktiv: !!h.currentSubscription }));
  }
  async function refresh() {
    if (running) { again = true; return; }              // Einstellungen während eines Abrufs geändert
    running = true;
    try {
      const c = config.get().strom;
      if (c.quelle !== 'tibber' || !config.token()) { status = { ...status, ok: null, error: null }; return; }
      const homes = await loadHomes();
      const home = homes.find((h) => h.id === c.tibberHome) || homes.find((h) => h.aktiv) || homes[0];
      if (!home) throw new Error('Kein Zuhause im Tibber-Konto gefunden');
      const q = c.abrechnung === 'viertelstunde' ? 'QUARTER_HOURLY' : 'HOURLY', id = JSON.stringify(home.id);
      const sub = (body) => gql(`{ viewer { home(id: ${id}) { ${body} } } }`).then((d) => d.viewer.home || {});
      const a = await sub(`currentSubscription { priceInfo(resolution: ${q}) { today { total startsAt } tomorrow { total startsAt } } }
        consumption(resolution: MONTHLY, last: 12) { nodes { from cost consumption unitPrice } }`);
      const pi = a.currentSubscription && a.currentSubscription.priceInfo;
      if (!pi) throw new Error('Für dieses Zuhause gibt es keinen aktiven Tibber-Vertrag');
      let n = store([...(pi.today || []), ...(pi.tomorrow || [])]);
      for (const x of ((a.consumption && a.consumption.nodes) || [])) {
        if (!x || !x.from) continue;
        const p = isNum(x.cost) && isNum(x.consumption) && x.consumption > 0 ? x.cost / x.consumption : isNum(x.unitPrice) ? x.unitPrice : null;
        const m = monthOf(Date.parse(x.from) + 12 * HOUR);
        if (p > 0 && m < monthOf(Date.now())) billed[m] = r4(p);
      }
      write(billedFile, billed);
      // Vergangenheit bis zum Beginn der Aufzeichnung (mindestens 31 Tage), rückwärts in Seiten
      const first = history.listDays()[0], goal = dayStart((first ? monthOf(dayStart(first)) : monthOf(Date.now() - 31 * 24 * HOUR)) + '-01');
      let before = '', guard = 0;
      while (guard++ < 60) {
        // vorhandene Lücke suchen: ist alles bis zum Ziel da, genügt die erste Seite
        const d = await sub(`currentSubscription { priceInfoRange(resolution: ${q}, last: ${q === 'HOURLY' ? 744 : 672}${before ? `, before: ${JSON.stringify(before)}` : ''}) { pageInfo { startCursor hasPreviousPage } nodes { total startsAt } } }`);
        const r = d.currentSubscription && d.currentSubscription.priceInfoRange;
        const nodes = (r && r.nodes) || [];
        const f = store(nodes); n += f;
        const oldest = Math.min(...nodes.map((x) => Date.parse(x && x.startsAt)).filter(Number.isFinite));
        if (!nodes.length || !Number.isFinite(oldest) || oldest <= goal || !r.pageInfo || !r.pageInfo.hasPreviousPage || !r.pageInfo.startCursor || r.pageInfo.startCursor === before) break;
        if (!f && complete(goal, oldest)) break;
        before = r.pageInfo.startCursor;
        await new Promise((res) => setTimeout(res, 500));
      }
      if (n) log(`Tibber: ${n} Strompreise übernommen.`);
      status = { ok: true, ts: Date.now(), error: null, home: home.id, homes };
    } catch (e) {
      const m = e.name === 'TimeoutError' ? 'Tibber antwortet nicht' : e.cause && e.cause.code ? `Tibber nicht erreichbar (${e.cause.code})` : e.message;
      if (status.error !== m) log(`Strompreise: ${m}`);
      status = { ...status, ok: false, ts: Date.now(), error: m };
    } finally { running = false; if (again) { again = false; setTimeout(refresh, 0); } else schedule(); }
  }
  const complete = (from, to) => { let miss = 0; for (let t = from; t < to; t += HOUR) if (!isNum(month(monthOf(t))[t])) miss++; return miss < 3; };
  function schedule() {
    clearTimeout(timer);
    const c = config.get().strom;
    if (c.quelle !== 'tibber' || !config.token()) return;
    timer = setTimeout(refresh, (status.ok ? 60 : 10) * 60000 + Math.random() * 120000);
  }

  /** Mittel der Stundenpreise eines Monats (laufender Monat: bis jetzt) */
  function average(m) {
    const now = Date.now(), a = Object.entries(month(m)).filter(([t, p]) => Number(t) <= now && isNum(p)).map((x) => x[1]);
    return a.length ? { ct: a.reduce((s, x) => s + x, 0) / a.length * 100, stunden: a.length } : null;
  }
  /** mittlere Abweichung früherer Rechnungen vom Stundenmittel */
  function correction() {
    const inv = config.get().strom.monatspreise, q = [];
    for (const m of new Set([...Object.keys(inv), ...Object.keys(billed)])) {
      const a = average(m), real = inv[m] ?? (billed[m] ? billed[m] * 100 : null);
      if (a && a.stunden >= 600 && real > 0 && m < monthOf(Date.now())) q.push([m, real / a.ct]);
    }
    const last = q.sort((x, y) => (x[0] < y[0] ? 1 : -1)).slice(0, 3).map((x) => x[1]).filter((x) => x > 0.6 && x < 1.6);
    return last.length ? last.reduce((s, x) => s + x, 0) / last.length : null;
  }
  /** Monatspreis in ct/kWh mit Herkunft */
  function monthPrice(m) {
    const c = config.get().strom;
    if (c.monatspreise[m]) return { ct: c.monatspreise[m], quelle: 'rechnung' };
    if (c.quelle === 'fest') return c.festpreis_ct ? { ct: c.festpreis_ct, quelle: 'fest' } : null;
    if (billed[m]) return { ct: r2(billed[m] * 100), quelle: 'tibber' };
    const today = dayOf(Date.now());
    if (m === today.slice(0, 7) && Number(today.slice(8, 10)) <= START_TAGE) {
      const v = monthPrice(prevMonth(m));
      if (v) return { ct: v.ct, quelle: 'vormonat', vorlaeufig: true };
    }
    const a = average(m); if (!a) return null;
    const k = correction();
    return { ct: r2(a.ct * (k || 1)), quelle: k ? 'mittel_korrigiert' : 'mittel', vorlaeufig: true };
  }

  const elecOf = (d) => d.strom_kwh;
  /** Kosten eines Tages in € */
  function dayCost(day, d) {
    const e = elecOf(d); if (e == null) return null;
    const c = config.get().strom, m = day.slice(0, 7);
    if (c.quelle === 'tibber' && c.abrechnung !== 'monat' && !c.monatspreise[m]) {
      const rows = hours.hoursOf(day), P = month(m);
      let prev = null, sum = 0, kwh = 0;
      for (const r of rows) {
        const x = r.v.energyConsTotal; let q = null;
        if (isNum(x)) { q = prev != null && x >= prev ? x - prev : 0; prev = x; }
        else if (isNum(r.v.hpElecPower)) q = r.v.hpElecPower / 1000 * Math.min(1, r.n ? 1 : 0);
        const p = P[r.t];
        if (q > 0 && isNum(p)) { sum += q * p; kwh += q; }
      }
      // Zähler zählen in ganzen kWh: mittlerer Preis der Verbrauchsstunden auf den Tagesverbrauch anwenden
      if (kwh > 0) return { eur: r2(sum / kwh * e), ct: r2(sum / kwh * 100), quelle: c.abrechnung };
      const a = Object.entries(P).filter(([t]) => dayOf(Number(t)) === day).map((x) => x[1]);
      if (a.length) { const p = a.reduce((s, x) => s + x, 0) / a.length; return { eur: r2(p * e), ct: r2(p * 100), quelle: 'tagesmittel' }; }
    }
    const p = monthPrice(m);
    return p ? { eur: r2(p.ct * e / 100), ct: p.ct, quelle: p.quelle, vorlaeufig: p.vorlaeufig } : null;
  }

  /** Energie, Kosten, Arbeitszahlen und Sole je Tag und Monat über alle Daten */
  async function energy() {
    const days = [], M = {};
    let n = 0;
    const today = dayOf(Date.now());
    for (const day of history.listDays()) {
      const d = analysis.daily(day, day)[0]; if (!d) continue;
      const heizStrom = d.strom_verdichter_heizen_kwh != null ? d.strom_verdichter_heizen_kwh + (d.strom_heizstab_heizen_kwh || 0) : null;
      const wwStrom = d.strom_verdichter_ww_kwh != null ? d.strom_verdichter_ww_kwh + (d.strom_heizstab_ww_kwh || 0) : null;
      const row = hours.dayRow(day), k = dayCost(day, d), L = row ? row.v : {};
      const o = { tag: day, vollstaendig: d.vollstaendig_ems_pct, aussen: d.aussen_mittel, waerme: d.waerme_kwh, waerme_heizen: d.waerme_heizen_kwh, waerme_ww: d.waerme_ww_kwh,
        strom: d.strom_kwh, strom_heizen: r2(heizStrom), strom_ww: r2(wwStrom), strom_stab: d.strom_heizstab_kwh, kosten: k ? k.eur : null, ct: k ? k.ct : null, starts: d.starts,
        sole: isNum(L['lauf.brineIn']) ? r2(L['lauf.brineIn']) : null, sole_aus: isNum(L['lauf.brineOut']) ? r2(L['lauf.brineOut']) : null };
      days.push(o);
      const m = M[day.slice(0, 7)] = M[day.slice(0, 7)] || { monat: day.slice(0, 7), tage: 0, kostentage: 0, _s: [], _min: [], _a: [] };
      m.tage++;
      for (const f of ['waerme', 'waerme_heizen', 'waerme_ww', 'strom', 'strom_heizen', 'strom_ww', 'strom_stab', 'kosten', 'starts']) if (o[f] != null) m[f] = (m[f] || 0) + o[f];
      if (o.kosten != null) { m.kostentage++; m.preis_quelle = k.quelle; m.vorlaeufig = !!k.vorlaeufig; }
      if (o.sole != null) { m._s.push(o.sole); m._min.push(o.sole); }
      if (o.aussen != null) m._a.push(o.aussen);
      if (++n % 5 === 0) await new Promise((r) => setImmediate(r));
    }
    const avg = (a) => (a.length ? r2(a.reduce((s, x) => s + x, 0) / a.length) : null);
    const months = Object.values(M).map(({ _s, _min, _a, ...m }) => {
      const p = monthPrice(m.monat), [y, mo] = m.monat.split('-').map(Number);
      const kh = m.strom && m.strom_heizen != null && m.kosten != null ? m.kosten / m.strom : null;
      return { ...Object.fromEntries(Object.entries(m).map(([k, x]) => [k, typeof x === 'number' ? r2(x) : x])), monatstage: new Date(y, mo, 0).getDate(), laufend: m.monat === today.slice(0, 7),
        az: m.strom ? r2(m.waerme / m.strom) : null, az_heizen: m.strom_heizen ? r2(m.waerme_heizen / m.strom_heizen) : null, az_ww: m.strom_ww ? r2(m.waerme_ww / m.strom_ww) : null,
        kosten_heizen: kh != null ? r2(kh * m.strom_heizen) : null, kosten_ww: kh != null && m.strom_ww != null ? r2(kh * m.strom_ww) : null,
        ct: m.kosten != null && m.strom ? r2(m.kosten / m.strom * 100) : p ? p.ct : null, preis_quelle: m.preis_quelle || (p ? p.quelle : null), vorlaeufig: m.preis_quelle ? m.vorlaeufig : !!(p && p.vorlaeufig),
        sole: avg(_s), sole_min: _min.length ? r2(Math.min(..._min)) : null, aussen: avg(_a) };
    });
    const sumUp = (list) => {
      const s = (f) => { const a = list.map((d) => d[f]).filter((x) => x != null); return a.length ? a.reduce((x, y) => x + y, 0) : null; };
      const q = (a, b) => (a != null && b ? r2(a / b) : null);
      return { tage: list.length, von: list.length ? list[0].tag : null, waerme: r2(s('waerme')), strom: r2(s('strom')), kosten: r2(s('kosten')), strom_stab: r2(s('strom_stab')),
        az: q(s('waerme'), s('strom')), az_heizen: q(s('waerme_heizen'), s('strom_heizen')), az_ww: q(s('waerme_ww'), s('strom_ww')) };
    };
    const c = config.get().strom, a = average(today.slice(0, 7));
    return { days, months, jahr: sumUp(days.slice(-365)), tarif: { quelle: c.quelle, abrechnung: c.abrechnung, konfiguriert: c.quelle === 'fest' ? !!c.festpreis_ct || !!Object.keys(c.monatspreise).length : !!config.token(),
      status: { ok: status.ok, error: status.error, ts: status.ts }, mittel_ct: a ? r2(a.ct) : null, korrektur: correction() ? Math.round((correction() - 1) * 1000) / 10 : null } };
  }

  /** alle Preise für die Datenbank */
  function prices(since) {
    const out = [];
    let files = []; try { files = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort(); } catch (_) {}
    for (const f of files) for (const [t, p] of Object.entries(month(f.slice(0, 7)))) if (Number(t) >= since) out.push([Number(t), p]);
    return out;
  }
  return { start: () => { refresh(); }, refresh, energy, dayCost, monthPrice, prices, loadHomes, status: () => ({ ...status, laeuft: running }), stop: () => clearTimeout(timer) };
}
module.exports = { createTariff };
