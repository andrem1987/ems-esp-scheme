'use strict';
/*
 * PostgreSQL-Anbindung. Die Dateien in config/ bleiben die Grundlage der App, die Datenbank bekommt
 * alles zusätzlich und dauerhaft. Fällt sie aus, läuft die App weiter; nach dem Wiederverbinden (und bei
 * jedem Start) werden fehlende Daten aus den Dateien nachgetragen. Alle Einfügungen sind wiederholbar.
 *
 * Verbindung: DATABASE_URL oder DB_HOST (auch Socket-Ordner), DB_PORT, DB_NAME, DB_USER, DB_PASSWORD
 */
const crypto = require('crypto');
const { dayOf, dayStart, nextDay } = require('./history');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS verlauf (
  t timestamptz PRIMARY KEY, n integer NOT NULL,
  v jsonb NOT NULL, lo jsonb, hi jsonb, s jsonb);
COMMENT ON TABLE verlauf IS 'Eine Zeile pro Minute: v = Mittel (Schaltwerte: Anteil an, 0-1), lo/hi = Min/Max, s = Namen der Schaltwerte, n = Abfragen';
CREATE TABLE IF NOT EXISTS rohwerte (
  t timestamptz NOT NULL, key text NOT NULL, wert text, zahl double precision, PRIMARY KEY (key, t));
COMMENT ON TABLE rohwerte IS 'Alle EMS-ESP-Werte, die nicht im Verlauf stehen; nur bei Änderung, Zahlen höchstens alle 5 min';
CREATE TABLE IF NOT EXISTS schaltungen (
  t timestamptz NOT NULL, id text NOT NULL, gruppe text, name text, aktion text, "an" boolean, wert text,
  ursache text, grundlage jsonb, PRIMARY KEY (t, id));
CREATE TABLE IF NOT EXISTS einstellungen (
  t timestamptz NOT NULL, key text NOT NULL, bezeichnung text, alt text, neu text, PRIMARY KEY (t, key));
COMMENT ON TABLE einstellungen IS 'Änderungen an Einstellungen; Ausgangsstand und aktueller Stand in konfiguration';
CREATE TABLE IF NOT EXISTS warmwasser (
  start timestamptz PRIMARY KEY, ende timestamptz, dauer_s integer, temp_vorher real, temp_nachher real, temp_max real,
  soll real, vorlauf_max real, waerme_kwh real, strom_kwh real, arbeitszahl real, heizstab_min real, starts integer,
  aussen real, desinfektion boolean, erzeuger text);
CREATE TABLE IF NOT EXISTS notizen (
  id text PRIMARY KEY, t timestamptz, text text, angelegt timestamptz, geaendert timestamptz, geloescht timestamptz);
CREATE TABLE IF NOT EXISTS tageswerte (tag date PRIMARY KEY, version integer NOT NULL, werte jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS konfiguration (
  id bigserial PRIMARY KEY, t timestamptz NOT NULL DEFAULT now(), art text NOT NULL, hash text NOT NULL, inhalt jsonb NOT NULL);
COMMENT ON TABLE konfiguration IS 'Jeder Stand von Steckbrief, Räumen (ohne Zugangsdaten), Layout, Mapping, Einstellungen';
CREATE INDEX IF NOT EXISTS konfiguration_art ON konfiguration (art, id DESC);
CREATE TABLE IF NOT EXISTS strompreise (t timestamptz PRIMARY KEY, eur_kwh real NOT NULL);
COMMENT ON TABLE strompreise IS 'Tibber-Preis je Stunde (Beginn t), brutto';
CREATE TABLE IF NOT EXISTS meldungen (t timestamptz NOT NULL, art text NOT NULL, titel text, text text, wichtig boolean, PRIMARY KEY (t, art));
CREATE TABLE IF NOT EXISTS oberflaeche (key text PRIMARY KEY, wert jsonb NOT NULL, geaendert timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS import_stand (tag text PRIMARY KEY, stand text NOT NULL);
CREATE OR REPLACE VIEW verlauf_werte AS
  SELECT t, e.key,
    CASE WHEN jsonb_typeof(e.value) = 'number' THEN (e.value #>> '{}')::double precision END AS zahl,
    e.value #>> '{}' AS wert
  FROM verlauf, LATERAL jsonb_each(v) e;
`;

const J = (x) => JSON.stringify(x).replace(/\\u0000/g, '');
const N = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const TS = (a) => `to_timestamp((${a})::double precision / 1000)`;
const SQL = {
  minutes: `INSERT INTO verlauf (t, n, v, lo, hi, s)
    SELECT ${TS("x->>'t'")}, COALESCE((x->>'n')::integer, 1), x->'v', x->'lo', x->'hi', x->'s' FROM jsonb_array_elements($1::jsonb) x ON CONFLICT DO NOTHING`,
  raw: `INSERT INTO rohwerte (t, key, wert, zahl)
    SELECT ${TS("x->>0")}, x->>1, x->>2, (x->>3)::double precision FROM jsonb_array_elements($1::jsonb) x ON CONFLICT DO NOTHING`,
  events: `INSERT INTO schaltungen (t, id, gruppe, name, aktion, "an", wert, ursache, grundlage)
    SELECT ${TS("x->>'ts'")}, x->>'id', x->>'group', x->>'name', x->>'action', (x->>'on')::boolean, x->>'value', x->>'reason', x->'basis'
    FROM jsonb_array_elements($1::jsonb) x ON CONFLICT DO NOTHING`,
  settings: `INSERT INTO einstellungen (t, key, bezeichnung, alt, neu)
    SELECT ${TS("x->>'ts'")}, x->>'key', x->>'label', x->>'old', x->>'new' FROM jsonb_array_elements($1::jsonb) x ON CONFLICT DO NOTHING`,
  notices: `INSERT INTO meldungen (t, art, titel, text, wichtig)
    SELECT ${TS("x->>'ts'")}, x->>'art', x->>'titel', x->>'text', (x->>'wichtig')::boolean FROM jsonb_array_elements($1::jsonb) x ON CONFLICT DO NOTHING`,
  dhw: `INSERT INTO warmwasser SELECT ${TS("x->>'start'")}, ${TS("x->>'end'")}, (x->>'dur')::integer, (x->>'tStart')::real, (x->>'tEnd')::real, (x->>'tMax')::real,
    (x->>'set')::real, (x->>'maxFlow')::real, (x->>'heat')::real, (x->>'elec')::real, (x->>'cop')::real, (x->>'auxMin')::real, (x->>'starts')::integer,
    (x->>'outdoor')::real, COALESCE((x->>'disinfect')::boolean, false), x->>'gen' FROM jsonb_array_elements($1::jsonb) x ON CONFLICT DO NOTHING`,
};
const LOGS = [['events', 'schaltungen', 't', 'ts'], ['settings', 'einstellungen', 't', 'ts'], ['dhw', 'warmwasser', 'start', 'start'], ['notices', 'meldungen', 't', 'ts']];

/**
 * sources: { events, settings, dhw } → () => alle Einträge (älteste zuerst)
 *          notes()  → Notizen;  configs() → { art: Inhalt };  daily(day) → Tageswerte | null;  dailyVersion
 */
function createDb({ env, history, sources, spillFile, log, fs, path }) {
  const off = { enabled: false, start() {}, minute() {}, row() {}, raw() {}, touch() {}, status: async () => ({ enabled: false }), stop: async () => {} };
  const url = (env.DATABASE_URL || '').trim(), host = (env.DB_HOST || '').trim();
  if (!url && !host) return off;
  let Pool;
  try { ({ Pool } = require('pg')); } catch (_) { log('Datenbank: Paket „pg“ fehlt (npm install) – es wird nur in Dateien gespeichert.'); return off; }

  const pool = new Pool({ ...(url ? { connectionString: url } : { host, port: Number(env.DB_PORT) || 5432, database: env.DB_NAME || 'ems', user: env.DB_USER || 'ems', password: env.DB_PASSWORD || undefined }),
    max: 3, connectionTimeoutMillis: 8000, statement_timeout: 120000, query_timeout: 130000, application_name: 'ems-heizung' });
  pool.on('error', () => {});                          // Abbruch einer ruhenden Verbindung: fällt beim nächsten Schreiben auf

  const queue = { minutes: [], raw: [], events: [], settings: [], dhw: [], notices: [] };
  let online = false, syncing = false, busy = false, stopped = false, lastErr = '', since = null, timer = null, wait = 2000;
  let notesHash = '', uiHash = '', priceHash = null, lastSmall = 0, lastDay = null;
  const confHash = {};

  async function insert(kind, rows, size = 300) {
    for (let i = 0; i < rows.length; i += size) await pool.query(SQL[kind], [J(rows.slice(i, i + size))]);
  }

  /* Rohwerte stehen in keiner Datei: was nicht in die Datenbank ging, wird zwischengelagert */
  function spill() {
    if (!queue.raw.length) return;
    try {
      fs.mkdirSync(path.dirname(spillFile), { recursive: true });
      fs.appendFileSync(spillFile, queue.raw.map((r) => JSON.stringify(r) + '\n').join(''));
      queue.raw = [];
    } catch (e) { if (queue.raw.length > 100000) queue.raw.splice(0, queue.raw.length - 100000); }
  }
  async function unspill() {
    // erst umbenennen, damit währenddessen neu Zwischengelagertes nicht verloren geht
    const tmp = spillFile + '.import';
    if (!fs.existsSync(tmp)) { if (!fs.existsSync(spillFile)) return; fs.renameSync(spillFile, tmp); }
    const rows = [];
    for (const l of fs.readFileSync(tmp, 'utf8').split('\n')) { if (l) try { rows.push(JSON.parse(l)); } catch (_) {} }
    await insert('raw', rows, 2000);
    fs.unlinkSync(tmp);
  }

  async function syncHistory() {
    const done = new Map((await pool.query('SELECT tag, stand FROM import_stand')).rows.map((r) => [r.tag, r.stand]));
    const today = dayOf(Date.now());
    let added = 0, days = 0;
    for (const day of history.listDays()) {
      const stand = String(history.dayMtime(day));
      if (day < today && done.get(day) === stand) continue;
      const rows = history.readDay(day);
      const have = new Set((await pool.query(`SELECT (extract(epoch FROM t) * 1000)::bigint::text AS t FROM verlauf WHERE t >= ${TS('$1')} AND t < ${TS('$2')}`,
        [dayStart(day), dayStart(nextDay(day))])).rows.map((r) => r.t));
      const miss = rows.filter((r) => Number.isFinite(r.t) && r.v && !have.has(String(r.t)));
      if (miss.length) { await insert('minutes', miss); added += miss.length; days++; }
      if (day < today) await pool.query('INSERT INTO import_stand VALUES ($1, $2) ON CONFLICT (tag) DO UPDATE SET stand = $2', [day, stand]);
    }
    return { added, days };
  }
  async function syncDaily() {
    const today = dayOf(Date.now());
    const have = new Set((await pool.query('SELECT tag::text AS tag FROM tageswerte WHERE version = $1', [sources.dailyVersion])).rows.map((r) => r.tag));
    for (const day of history.listDays()) {
      if (day >= today || have.has(day)) continue;
      const w = sources.daily(day);
      if (w) await pool.query(`INSERT INTO tageswerte VALUES ($1, $2, $3) ON CONFLICT (tag) DO UPDATE SET version = $2, werte = $3`, [day, sources.dailyVersion, J(w)]);
    }
    lastDay = today;
  }
  /** Notizen und Konfiguration: nur bei Änderung */
  async function syncSmall() {
    lastSmall = Date.now();
    const notes = sources.notes(), nh = J(notes);
    if (nh !== notesHash) {
      await pool.query(`INSERT INTO notizen SELECT x->>'id', ${TS("x->>'ts'")}, x->>'text', ${TS("x->>'created'")}, ${TS("x->>'updated'")}, NULL FROM jsonb_array_elements($1::jsonb) x
        ON CONFLICT (id) DO UPDATE SET t = EXCLUDED.t, text = EXCLUDED.text, geaendert = EXCLUDED.geaendert, geloescht = NULL`, [nh]);
      await pool.query('UPDATE notizen SET geloescht = now() WHERE geloescht IS NULL AND NOT (id = ANY($1::text[]))', [notes.map((x) => x.id)]);
      notesHash = nh;
    }
    const pr = sources.prices(priceHash === null ? 0 : Date.now() - 62 * 86400000), ph = J(pr.slice(-1500));
    if (pr.length && ph !== priceHash) {
      for (let i = 0; i < pr.length; i += 5000) await pool.query(`INSERT INTO strompreise SELECT ${TS('x->>0')}, (x->>1)::real FROM jsonb_array_elements($1::jsonb) x
        ON CONFLICT (t) DO UPDATE SET eur_kwh = EXCLUDED.eur_kwh`, [J(pr.slice(i, i + 5000))]);
    }
    priceHash = ph;
    const ui = sources.ui(), uh = J(ui);
    if (uh !== uiHash) {
      await pool.query(`INSERT INTO oberflaeche SELECT key, value FROM jsonb_each($1::jsonb)
        ON CONFLICT (key) DO UPDATE SET wert = EXCLUDED.wert, geaendert = now() WHERE oberflaeche.wert IS DISTINCT FROM EXCLUDED.wert`, [uh]);
      await pool.query('DELETE FROM oberflaeche WHERE NOT (key = ANY($1::text[]))', [Object.keys(ui)]);
      uiHash = uh;
    }
    for (const [art, inhalt] of Object.entries(sources.configs())) {
      if (inhalt == null) continue;
      const txt = J(inhalt), hash = crypto.createHash('sha256').update(txt).digest('hex');
      if (confHash[art] === hash) continue;
      await pool.query(`INSERT INTO konfiguration (art, hash, inhalt) SELECT $1::text, $2::text, $3::jsonb
        WHERE (SELECT hash FROM konfiguration WHERE art = $1::text ORDER BY id DESC LIMIT 1) IS DISTINCT FROM $2::text`, [art, hash, txt]);
      confHash[art] = hash;
    }
  }

  async function fullSync() {
    syncing = true;                                    // ab jetzt sammelt die Warteschlange mit, der Rest kommt aus den Dateien
    for (const k of ['minutes', 'events', 'settings', 'dhw', 'notices']) queue[k] = [];
    const h = await syncHistory();
    let logs = 0;
    for (const [kind, table, col, tsKey] of LOGS) {
      const { rows: [{ m }] } = await pool.query(`SELECT (extract(epoch FROM max(${col})) * 1000)::bigint::text AS m FROM ${table}`);
      const from = m == null || kind === 'settings' ? -Infinity : Number(m) - 86400000;   // Einstellungen können rückwirkend eingetragen werden
      const rows = sources[kind]().filter((e) => e[tsKey] >= from);
      const c = async () => Number((await pool.query(`SELECT count(*) AS c FROM ${table}`)).rows[0].c);
      const before = await c();
      await insert(kind, rows);
      logs += (await c()) - before;
    }
    await unspill();
    notesHash = ''; uiHash = ''; priceHash = null; for (const k of Object.keys(confHash)) delete confHash[k];
    await syncSmall();
    await syncDaily();
    if (h.added || logs) log(`Datenbank: ${h.added} Minuten aus ${h.days} Tag(en) und ${logs} Protokolleinträge aus den Dateien nachgetragen.`);
  }

  async function drain() {
    for (const kind of ['minutes', 'events', 'settings', 'dhw', 'notices', 'raw']) {
      if (!queue[kind].length) continue;
      const rows = queue[kind].slice();
      await insert(kind, rows, kind === 'raw' ? 2000 : 300);
      queue[kind].splice(0, rows.length);
    }
  }

  async function step() {
    if (stopped || busy) return;
    busy = true;
    try {
      if (!online) {
        await pool.query(SCHEMA);
        await pool.query("DELETE FROM einstellungen WHERE key LIKE 'app.%'");   // nur Version 2.2.0
        await fullSync();
        online = true; syncing = false; since = Date.now(); wait = 2000;
        log('Datenbank: verbunden, alle Daten sind abgeglichen.');
        lastErr = '';
      }
      await drain();
      if (Date.now() - lastSmall > 60000) await syncSmall();
      if (lastDay !== dayOf(Date.now() - 120000)) await syncDaily();
      schedule(5000);
    } catch (e) {
      online = false; syncing = false;
      const msg = e.code || e.message || 'Fehler';
      if (msg !== lastErr) log(`Datenbank nicht verfügbar (${e.message || msg}) – es wird weiter in Dateien gespeichert und später nachgetragen.`);
      lastErr = msg;
      spill();
      schedule(wait); wait = Math.min(60000, wait * 2);
    } finally { busy = false; }
  }
  function schedule(ms) { clearTimeout(timer); if (!stopped) timer = setTimeout(step, ms); }

  let cache = null;
  return {
    enabled: true,
    start: () => step(),
    minute: (line) => { if (online || syncing) queue.minutes.push(line); },
    row: (kind, e) => { if (online || syncing) queue[kind].push(e); },
    raw: (rows) => { queue.raw.push(...rows); if (!online && !syncing && queue.raw.length > 500) spill(); },
    connected: () => online || syncing,
    /** Notizen/Konfiguration geändert → beim nächsten Schritt schreiben */
    touch: () => { lastSmall = 0; },
    async status() {
      const base = { enabled: true, connected: online, syncing, since: online ? since : null, error: online || syncing ? null : lastErr || null };
      if (!online) return base;
      if (cache && Date.now() - cache.ts < 30000) return { ...base, ...cache.data };
      try {
        const { rows: [r] } = await pool.query(`SELECT pg_database_size(current_database())::float8 AS bytes, (SELECT count(*) FROM verlauf)::float8 AS minuten,
          (extract(epoch FROM (SELECT min(t) FROM verlauf)) * 1000)::float8 AS von, (extract(epoch FROM (SELECT max(t) FROM verlauf)) * 1000)::float8 AS bis,
          (SELECT count(*) FROM rohwerte)::float8 AS rohwerte, (SELECT count(*) FROM schaltungen)::float8 AS schaltungen,
          (SELECT count(*) FROM einstellungen)::float8 AS einstellungen, (SELECT count(*) FROM warmwasser)::float8 AS warmwasser,
          (SELECT count(*) FROM notizen WHERE geloescht IS NULL)::float8 AS notizen`);
        cache = { ts: Date.now(), data: r };
        return { ...base, ...r };
      } catch (_) { return base; }
    },
    /** beim Beenden: Warteschlange noch schreiben, höchstens 4 s */
    async stop() {
      stopped = true; clearTimeout(timer);
      const work = (async () => {
        for (let i = 0; busy && i < 30; i++) await new Promise((r) => setTimeout(r, 100));
        if (online && !busy) await drain();
      })().catch(() => {});
      await Promise.race([work, new Promise((r) => setTimeout(r, 4000))]);
      spill();
      pool.end().catch(() => {});
    },
  };
}

/** Rohwerte: Schalt- und Textwerte bei jeder Änderung, Zahlen bei Änderung höchstens alle 5 Minuten */
function createRawTracker(minMs = 300000) {
  const last = new Map();
  return (raw, covered, ts) => {
    const out = [];
    for (const [k, v] of Object.entries(raw)) {
      if (covered.has(k) || v == null || typeof v === 'object') continue;
      const p = last.get(k);
      if (p && (p.v === v || (typeof v === 'number' && ts - p.ts < minMs))) continue;
      last.set(k, { v, ts });
      out.push([ts, k, String(v), N(v)]);
    }
    return out;
  };
}
module.exports = { createDb, createRawTracker };
