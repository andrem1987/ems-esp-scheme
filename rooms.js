'use strict';
/*
 * Raumdaten aus externen Quellen (config/rooms.json).
 *   openhab:<item>  openHAB-REST (gesammelt über /rest/items?fields=name,state, sonst einzeln)
 *   ha:<entität>    Home Assistant, siehe homeassistant.js
 *   ems:<schlüssel> Rohwert aus EMS-ESP (z. B. thermostat.hc1.currtemp)
 *   push:<name>     Wert, der per POST /api/ingest geliefert wird
 * Ein Ausfall einer Quelle wird nur beim Wechsel geloggt und hält die Abfrage nie auf.
 */

const { createHomeAssistant, IS_HA } = require('./homeassistant');

const TEMPLATE = {
  _info: 'Räume für das Analyse-Paket. Quellen: openhab:<Item>, ha:<Entität aus Home Assistant>, ems:<EMS-ESP-Schlüssel>, push:<Name> (POST /api/ingest). Änderungen werden ohne Neustart übernommen.',
  sources: { openhab: { url: '', token: '' }, homeassistant: { url: '', token: '' } },
  rooms: [],
};
const FIELDS = ['temp', 'setpoint', 'valve', 'window', 'humidity'];
const MASK = '••••••';
const PUSH_MAX_AGE = 15 * 60 * 1000;
const norm = (k) => String(k).toLowerCase().replace(/_/g, '.');
/** Quelle ohne Präfix: „sensor.wohnzimmer“ ist eine Home-Assistant-Entität, alles andere ein openHAB-Item */
const fixRef = (r) => {
  const t = String(r || '').trim().replace(/^(homeassistant|hass):/i, 'ha:');
  return !t ? '' : /^(openhab|ha|ems|push):/.test(t) ? t : IS_HA.test(t) ? 'ha:' + t : 'openhab:' + t;
};
const SRC_NAME = { openhab: 'openHAB', ha: 'Home Assistant' };

/** openHAB-/EMS-Zustand in Zahl oder Schaltwert umwandeln */
function parseState(s) {
  if (s == null) return null;
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  if (typeof s === 'boolean') return s;
  const t = String(s).trim();
  if (!t || /^(NULL|UNDEF|null|undefined)$/.test(t)) return null;
  if (/^(ON|OPEN|TILTED|an|ein|offen|geöffnet|geoeffnet|gekippt|true)$/i.test(t)) return true;
  if (/^(OFF|CLOSED|aus|zu|geschlossen|false)$/i.test(t)) return false;
  const n = parseFloat(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
function toFraction(x) {               // Ventil/Stellantrieb als Anteil offen (0–1)
  if (x == null) return null;
  if (typeof x === 'boolean') return x ? 1 : 0;
  return Math.max(0, Math.min(1, x > 1 ? x / 100 : x));
}

// Demo-Räume (nur im Demo-Modus, solange rooms.json keine Räume enthält; Werte kommen per push:)
const DEMO_ROOMS = [
  { id: 'wz', name: 'Wohnzimmer', floor: 'EG', area: 32, circuit: 'hc2', lead: true, temp: 'push:wz_temp', setpoint: 'push:wz_soll', valve: 'push:wz_ventil', window: 'push:wz_fenster', humidity: 'push:wz_feuchte' },
  { id: 'ku', name: 'Küche', floor: 'EG', area: 14, circuit: 'hc2', lead: false, temp: 'push:ku_temp', setpoint: 'push:ku_soll', valve: 'push:ku_ventil', window: 'push:ku_fenster' },
  { id: 'sz', name: 'Schlafzimmer', floor: 'OG', area: 15, circuit: 'hc1', lead: false, temp: 'push:sz_temp', setpoint: 'push:sz_soll', valve: 'push:sz_ventil', window: 'push:sz_fenster', humidity: 'push:sz_feuchte' },
];

function createRooms({ file, env, log, fs, path, demo }) {
  let cfg = TEMPLATE;
  const values = {};            // Ref -> Wert
  const rawState = {};          // Ref -> Rohzustand der Quelle (z. B. „21.5 °C“)
  const lastSeen = {};          // Ref -> Zeit des letzten gültigen Werts
  let missingKey = null;        // zuletzt geloggte Liste fehlender Items
  const push = {};              // Name -> { v, ts }
  const status = {};            // Quelle -> 'ok' | Fehlertext
  let inflight = false;

  function load() {
    try {
      if (!fs.existsSync(file)) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file + '.tmp', JSON.stringify(TEMPLATE, null, 2));
        fs.renameSync(file + '.tmp', file);
        log(`Vorlage ${file} angelegt (Räume für das Analyse-Paket).`);
      }
      const c = JSON.parse(fs.readFileSync(file, 'utf8'));
      cfg = { sources: c.sources || {}, rooms: Array.isArray(c.rooms) ? c.rooms.filter((r) => r && r.id) : [] };
      for (const r of cfg.rooms) for (const f of FIELDS) if (r[f]) r[f] = fixRef(r[f]);
      // doppelte Kennungen würden sich im Verlauf überschreiben: eindeutig machen und melden
      const seen = new Set();
      for (const r of cfg.rooms) {
        if (!seen.has(r.id)) { seen.add(r.id); continue; }
        const base = `${r.id}_${String(r.floor || '').toLowerCase().replace(/[^\w-]/g, '') || 'x'}`;
        let n = base, i = 2;
        while (seen.has(n)) n = `${base}${i++}`;
        log(`rooms.json: Kennung „${r.id}“ ist doppelt – „${r.name || r.id}“ wird als „${n}“ geführt. Bitte eindeutige Kennungen vergeben.`);
        r.id = n; seen.add(n);
      }
      if (demo && !cfg.rooms.length) { cfg.rooms = DEMO_ROOMS; cfg.demo = true; }
      log(`Räume geladen: ${cfg.rooms.length}${cfg.demo ? ' (Demo-Räume)' : ''}`);
    } catch (e) { log(`rooms.json fehlerhaft (${e.message}) – keine Räume aktiv.`); cfg = { sources: {}, rooms: [], error: true }; }
  }
  load();
  fs.watchFile(file, { interval: 5000 }, (a, b) => { if (a.mtimeMs !== b.mtimeMs) load(); });

  const ohCfg = () => {
    const o = (cfg.sources && cfg.sources.openhab) || {};
    return { url: String(env.OPENHAB_URL || o.url || '').trim().replace(/\/+$/, ''), token: String(env.OPENHAB_TOKEN || o.token || '').trim() };
  };
  function setStatus(src, st) {
    if (status[src] === st) return;
    const was = status[src];
    status[src] = st;
    if (st === 'ok') { if (was) log(`Raumdaten: Quelle ${src} antwortet wieder.`); }
    else log(`Raumdaten: Quelle ${src} nicht erreichbar (${st}).`);
  }
  const haCfg = () => {
    const o = (cfg.sources && cfg.sources.homeassistant) || {};
    return { url: String(env.HOMEASSISTANT_URL || o.url || '').trim().replace(/\/+$/, '').replace(/\/api$/, ''), token: String(env.HOMEASSISTANT_TOKEN || o.token || '').trim() };
  };
  let haKey = null;
  const ha = createHomeAssistant({ conf: haCfg, onStatus: (st, i) => {
    if (st !== 'ok') { haKey = null; delete status.haMissing; return setStatus('ha', st); }
    const k = i.missing.join(',') + '|' + i.total;
    if (k !== haKey) log(`Raumdaten: Home Assistant verbunden, ${i.found} von ${i.total} Entitäten gefunden${i.missing.length ? ` – fehlen: ${i.missing.join(', ')}` : ''}.`);
    haKey = k; status.ha = 'ok'; status.haMissing = i.missing;
  } });
  const refs = () => {
    const out = [];
    for (const r of cfg.rooms) for (const f of FIELDS) if (r[f]) out.push(String(r[f]));
    return out;
  };

  /** Quellen unabhängig voneinander abfragen (asynchron, überlappt nie, blockiert die EMS-Abfrage nicht) */
  async function poll() {
    const mine = refs().filter((x) => x.startsWith('ha:')).map((x) => x.slice(3));
    if (!mine.length) { delete status.ha; delete status.haMissing; }
    if (!refs().some((x) => x.startsWith('openhab:'))) { delete status.openhab; delete status.openhabMissing; }
    await Promise.all([pollOpenhab(), ha.poll(mine)]);
  }
  async function pollOpenhab() {
    if (inflight) return;
    const items = [...new Set(refs().filter((x) => x.startsWith('openhab:')).map((x) => x.slice(8)))];
    if (!items.length) return;
    const { url, token } = ohCfg();
    if (!url) { setStatus('openhab', 'keine URL konfiguriert'); return; }
    inflight = true;
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    try {
      const res = await fetch(`${url}/rest/items?fields=name,state`, { headers, signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const list = await res.json();
        const want = new Set(items), found = new Set();
        const now = Date.now();
        for (const it of list) if (want.has(it.name)) {
          const k = 'openhab:' + it.name;
          values[k] = parseState(it.state); rawState[k] = it.state; found.add(it.name);
          if (values[k] != null) lastSeen[k] = now;
        }
        const missing = items.filter((x) => !found.has(x));
        for (const m of missing) delete values['openhab:' + m];
        status.openhabMissing = missing;
        const mk = missing.join(',') + '|' + items.length;
        if (status.openhab !== 'ok' || mk !== missingKey) {
          log(`Raumdaten: openHAB verbunden, ${found.size} von ${items.length} Items gefunden${missing.length ? ` – fehlen: ${missing.join(', ')}` : ''}.`);
          missingKey = mk;
        }
        status.openhab = 'ok';
      } else {
        // Sammelabfrage nicht erlaubt: einzeln versuchen
        let ok = 0;
        for (const it of items) {
          try {
            const r = await fetch(`${url}/rest/items/${encodeURIComponent(it)}/state`, { headers: { ...headers, Accept: 'text/plain' }, signal: AbortSignal.timeout(4000) });
            if (r.ok) { const t = await r.text(); values['openhab:' + it] = parseState(t); rawState['openhab:' + it] = t; if (values['openhab:' + it] != null) lastSeen['openhab:' + it] = Date.now(); ok++; }
          } catch (_) {}
        }
        setStatus('openhab', ok ? 'ok' : `HTTP ${res.status}`);
      }
    } catch (e) {
      // keine veralteten Werte weiterverwenden
      for (const k of Object.keys(values)) if (k.startsWith('openhab:')) delete values[k];
      setStatus('openhab', e.name === 'TimeoutError' ? 'Zeitüberschreitung' : e.cause?.code || e.message);
    } finally { inflight = false; }
  }

  function ingest(obj, ts) {
    let n = 0;
    for (const [k, v] of Object.entries(obj || {})) {
      if (!/^[\w.\-:]{1,80}$/.test(k)) continue;
      push[k] = { v: parseState(v), ts }; rawState['push:' + k] = String(v); if (push[k].v != null) lastSeen['push:' + k] = ts; n++;
    }
    return n;
  }

  function valueOf(ref, raw, ts, field) {
    if (!ref) return null;
    const s = String(ref);
    if (s.startsWith('ha:')) {
      const p = ha.read(s.slice(3), field), v = parseState(p.state);
      if (v != null) lastSeen[`${s}|${field}`] = ts;
      return p.pct && field === 'valve' && typeof v === 'number' ? v / 100 : v;
    }
    if (s.startsWith('openhab:')) return values[s] ?? null;
    if (s.startsWith('ems:')) return parseState(raw ? raw[norm(s.slice(4))] : null);
    if (s.startsWith('push:')) { const p = push[s.slice(5)]; return p && ts - p.ts < PUSH_MAX_AGE ? p.v : null; }
    return null;
  }

  /** aktuelle Raumwerte: { id: { temp, setpoint, valve (0–1), window (bool), humidity } } */
  function snapshot(raw, ts) {
    const out = {};
    for (const r of cfg.rooms) {
      const num = (x) => (typeof x === 'boolean' ? null : x);
      const o = {
        temp: num(valueOf(r.temp, raw, ts, 'temp')), setpoint: num(valueOf(r.setpoint, raw, ts, 'setpoint')),
        valve: toFraction(valueOf(r.valve, raw, ts, 'valve')), humidity: num(valueOf(r.humidity, raw, ts, 'humidity')),
      };
      const w = valueOf(r.window, raw, ts, 'window');
      o.window = w == null ? null : typeof w === 'boolean' ? w : w > 0;
      for (const k of Object.keys(o)) if (o[k] == null) delete o[k];
      out[r.id] = o;
    }
    // Räume ohne eigenen Thermostat: Ventilstellung des steuernden Raums (auch für Verlauf und Tageswerte)
    for (const r of cfg.rooms) {
      if (r.thermostat && !r.valve && out[r.thermostat] && out[r.thermostat].valve != null) out[r.id].valve = out[r.thermostat].valve;
    }
    return out;
  }
  /** Räume mit Stammdaten und aktuellen Werten (für Schaltprotokoll und Oberfläche) */
  function list(raw, ts) {
    const snap = snapshot(raw, ts);
    return cfg.rooms.map((r) => ({ id: r.id, name: r.name || r.id, floor: r.floor || '', area: r.area ?? null,
      circuit: r.circuit || '', lead: !!r.lead, thermostat: r.thermostat || null, ...snap[r.id] }));
  }

  /** Je Raum und Feld: Quelle, Rohzustand, umgerechneter Wert, letzter gültiger Wert, Status */
  function details(raw, ts) {
    const out = detailsOwn(raw, ts), byId = Object.fromEntries(out.map((r) => [r.id, r]));
    for (const r of out) {
      const t = r.thermostat && byId[r.thermostat];
      if (t && !r.fields.valve && t.fields.valve) r.fields.valve = { ...t.fields.valve, inherited: t.id };
    }
    return out;
  }
  function detailsOwn(raw, ts) {
    const haMissing = new Set(status.haMissing || []);
    const missing = new Set((status.openhabMissing || []).map((x) => 'openhab:' + x));
    return cfg.rooms.map((r) => {
      const fields = {};
      for (const f of FIELDS) {
        if (!r[f]) continue;
        const ref = String(r[f]), src = ref.split(':')[0];
        let v = valueOf(ref, raw, ts, f), state = rawState[ref];
        if (src === 'ha') state = ha.read(ref.slice(3), f).state;
        if (src === 'ems') { state = raw ? raw[norm(ref.slice(4))] : undefined; if (v != null) lastSeen[ref] = ts; }
        if (f === 'valve') v = toFraction(v);
        let st = 'ok';
        if (src === 'openhab' && status.openhab && status.openhab !== 'ok') st = 'quelle';
        else if (src === 'ha' && status.ha && status.ha !== 'ok') st = 'quelle';
        else if (missing.has(ref) || (src === 'ha' && haMissing.has(ref.slice(3).split('.').slice(0, 2).join('.')))) st = 'fehlt';
        else if (src === 'ha' && v == null) st = ha.has(ref.slice(3)) ? 'leer' : 'keinwert';
        else if (v == null) st = state === undefined ? 'keinwert' : 'leer';
        fields[f] = { ref, source: src, item: ref.slice(src.length + 1), state: state == null ? null : String(state), value: v, lastSeen: lastSeen[src === 'ha' ? `${ref}|${f}` : ref] || null, status: st };
      }
      return { id: r.id, name: r.name || r.id, floor: r.floor || '', area: r.area ?? null, circuit: r.circuit || '', lead: !!r.lead,
        heizlast_w: r.heizlast_w ?? null, norm_innen_c: r.norm_innen_c ?? null, kreise: r.kreise ?? null, thermostat: r.thermostat || null, fields };
    });
  }

  /** Konfiguration ohne Geheimnisse (Token maskiert) */
  function publicConfig() {
    const s = JSON.parse(JSON.stringify(cfg));
    if (s.sources && s.sources.openhab && s.sources.openhab.token) s.sources.openhab.token = MASK;
    if (s.sources && s.sources.homeassistant && s.sources.homeassistant.token) s.sources.homeassistant.token = MASK;
    return { ...s, demoRooms: !!cfg.demo, envOverride: { url: !!env.OPENHAB_URL, token: !!env.OPENHAB_TOKEN, haUrl: !!env.HOMEASSISTANT_URL, haToken: !!env.HOMEASSISTANT_TOKEN } };
  }
  function saveConfig(c) {
    if (!c || typeof c !== 'object' || !Array.isArray(c.rooms)) throw Object.assign(new Error('Ungültige Raumkonfiguration'), { status: 400 });
    const old = (cfg.sources && cfg.sources.openhab) || {};
    const oh = (c.sources && c.sources.openhab) || {};
    const oldHa = (cfg.sources && cfg.sources.homeassistant) || {};
    const hs = (c.sources && c.sources.homeassistant) || { url: oldHa.url, token: MASK };   // nicht mitgeschickt: unverändert lassen
    for (const [n, u] of [['openHAB', oh.url], ['Home Assistant', hs.url]]) if (u && !/^https?:\/\//i.test(String(u).trim())) throw Object.assign(new Error(`${n}: Adresse muss mit http:// oder https:// beginnen`), { status: 400 });
    const ids = c.rooms.map((r) => String(r && r.id || ''));
    const dup = ids.filter((x, i) => x && ids.indexOf(x) !== i);
    if (dup.length) throw Object.assign(new Error(`Kennung doppelt: ${[...new Set(dup)].join(', ')} – jede Kennung darf nur einmal vorkommen`), { status: 400 });
    const next = {
      _info: TEMPLATE._info,
      sources: { ...(c.sources || {}), openhab: { url: String(oh.url || '').trim(), token: oh.token === MASK ? old.token || '' : String(oh.token || '').trim() },
        homeassistant: { url: String(hs.url || '').trim(), token: hs.token === MASK ? oldHa.token || '' : String(hs.token || '').trim() } },
      rooms: c.rooms.filter((r) => r && /^[\w-]{1,40}$/.test(String(r.id || ''))).map((r) => {
        const o = { id: String(r.id), name: String(r.name || r.id) };
        if (r.floor) o.floor = String(r.floor);
        if (r.area !== '' && r.area != null && Number.isFinite(Number(r.area))) o.area = Number(r.area);
        if (r.circuit) o.circuit = String(r.circuit);
        o.lead = !!r.lead;
        // optionale Angaben für den hydraulischen Abgleich
        for (const [k, lo, hi] of [['heizlast_w', 0, 20000], ['norm_innen_c', 10, 30], ['kreise', 1, 20]]) {
          const n = Number(r[k]);
          if (r[k] !== '' && r[k] != null && Number.isFinite(n) && n >= lo && n <= hi) o[k] = k === 'kreise' ? Math.round(n) : n;
        }
        for (const f of FIELDS) if (r[f]) o[f] = fixRef(r[f]);
        if (r.thermostat) o.thermostat = String(r.thermostat);
        return o;
      }),
    };
    // Räume ohne eigenen Thermostat: Verweis auf den Raum, dessen Thermostat ihr Ventil steuert
    const byId = Object.fromEntries(next.rooms.map((r) => [r.id, r]));
    for (const r of next.rooms) {
      if (!r.thermostat) continue;
      const t = byId[r.thermostat];
      if (!t) throw Object.assign(new Error(`${r.name}: Thermostat-Raum „${r.thermostat}“ gibt es nicht`), { status: 400 });
      if (t.id === r.id) throw Object.assign(new Error(`${r.name}: Ein Raum kann nicht über sich selbst geregelt werden`), { status: 400 });
      if (t.thermostat) throw Object.assign(new Error(`${r.name}: „${t.name}“ hängt selbst an einem anderen Thermostat – bitte direkt „${t.thermostat}“ wählen`), { status: 400 });
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2));
    fs.renameSync(file + '.tmp', file);
    load();
    poll().catch(() => {});
  }
  /** vorhandene Items beider Systeme als Auswahlhilfe */
  async function items() {
    const out = [], { url, token } = ohCfg();
    const oh = async () => {
      if (!url) return;
      const r = await fetch(`${url}/rest/items?fields=name,label,type`, { headers: { Accept: 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, signal: AbortSignal.timeout(15000) });
      if (r.ok) for (const i of await r.json()) if (i.type !== 'Group') out.push({ ref: i.name, label: String(i.label || ''), fields: [] });
    };
    await Promise.allSettled([oh(), ha.items().then((l) => out.push(...l))]);
    return out.sort((a, b) => a.ref.localeCompare(b.ref));
  }
  /** gestörte Quellen, die Räume tatsächlich nutzen */
  const problems = () => ['openhab', 'ha'].filter((s) => status[s] && status[s] !== 'ok' && refs().some((x) => x.startsWith(s + ':'))).map((s) => `${SRC_NAME[s]}: ${status[s]}`);
  /** Räume ohne Zugangsdaten und Adressen (für das Analyse-Paket) */
  function exportRooms() {
    return cfg.rooms.map((r) => {
      const o = { id: r.id, name: r.name || r.id, floor: r.floor || null, area: r.area ?? null, circuit: r.circuit || null, lead: !!r.lead, thermostat: r.thermostat || null,
        heizlast_w: r.heizlast_w ?? null, norm_innen_c: r.norm_innen_c ?? null, kreise: r.kreise ?? null, sources: {} };
      for (const f of FIELDS) if (r[f]) o.sources[f] = String(r[f]).split(':')[0];
      return o;
    });
  }

  return { items, problems, broken: () => !!cfg.error, isDemo: () => !!cfg.demo, details, poll, ingest, snapshot, list, publicConfig, saveConfig, exportRooms, status: () => ({ ...status }), rooms: () => cfg.rooms };
}

module.exports = { createRooms, parseState };
