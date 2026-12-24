'use strict';
/*
 * Einstellungen und ihre Änderungen.
 * Beobachtet alle Rohwerte, die auf die Einschlussmuster passen (und auf keines der
 * Ausschlussmuster), und hält jede Änderung mit Zeit, altem und neuem Wert fest.
 * Kurze Ausreißer werden gefiltert: Ein neuer Wert gilt erst, wenn er in zwei
 * aufeinanderfolgenden Abfragen gleich ist.
 *
 * Datei (logs/settings.json):
 *   { "baseline": { "ts": …, "values": {key: Wert} },   Ausgangsstand beim ersten Start
 *     "current":  {key: Wert},                          zuletzt bestätigter Stand
 *     "changes":  [ { ts, key, old, new, label? } ] }
 * Außer den Rohwerten der Heizung: raum.<id>.soll (Soll-Temperaturen der Räume).
 */

const { createArchive } = require('./archive');
const ROOM_HOLD_MS = 2 * 60000;
const same = (a, b) => String(a) === String(b);
const clean = (v) => (typeof v === 'number' ? v : v == null ? null : String(v).trim());

function createSettings({ file, max, onAdd, log, fs, path }) {
  const archive = createArchive({ file, keyOf: (e) => `${e.ts}|${e.key}`, log, fs, path });
  let dirty = false;
  let data = { baseline: null, current: {}, changes: [] };
  try {
    const d = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (d && typeof d === 'object') data = { baseline: d.baseline || null, current: d.current || {}, changes: Array.isArray(d.changes) ? d.changes : [], ...(d.raumVerlauf ? { raumVerlauf: true } : {}) };
    // Version 2.2.0 hat auch Einstellungen der App (app.*) eingetragen: wieder entfernen
    const app = (k) => k.startsWith('app.'), n = data.changes.length;
    data.changes = data.changes.filter((c) => !app(c.key));
    for (const o of [data.current, data.baseline && data.baseline.values]) for (const k of Object.keys(o || {})) if (app(k)) { delete o[k]; dirty = true; }
    if (data.changes.length !== n) dirty = true;
  } catch (_) {}
  const pending = new Map();   // key -> Kandidat aus der vorigen Abfrage

  function save() {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify(data));
      fs.renameSync(file + '.tmp', file);
      dirty = false;
    } catch (e) { log(`Einstellungs-Protokoll konnte nicht gespeichert werden: ${e.code || e.message}`); }
  }

  /** raw: normalisierte Rohwerte, include/exclude: RegExp */
  function track(raw, include, exclude, ts) {
    const seen = {};
    for (const [k, v0] of Object.entries(raw)) {
      if (!include.test(k) || exclude.test(k)) continue;
      const v = clean(v0);
      if (v === null || v === '') continue;
      seen[k] = v;
    }
    if (!data.baseline) {
      data.baseline = { ts, values: { ...seen } };
      data.current = { ...seen };
      log(`Einstellungen: Ausgangsstand mit ${Object.keys(seen).length} Werten gespeichert.`);
      save();
      return 0;
    }
    let n = 0;
    for (const [k, v] of Object.entries(seen)) {
      if (!(k in data.current)) {          // neu aufgetauchter Wert: still in den Ausgangsstand übernehmen
        data.current[k] = v;
        if (!(k in data.baseline.values)) data.baseline.values[k] = v;
        dirty = true;
        continue;
      }
      if (same(data.current[k], v)) { pending.delete(k); continue; }
      const p = pending.get(k);
      if (p !== undefined && same(p, v)) {
        data.changes.push({ ts, key: k, old: data.current[k], new: v });
        data.current[k] = v;
        pending.delete(k);
        n++;
      } else pending.set(k, v);
    }
    if (n) {
      if (onAdd) for (const e of data.changes.slice(-n)) onAdd(e);
      archive.trim(data.changes, max);
      log(`Einstellungen: ${n} Änderung(en) erkannt.`);
    }
    if (n || dirty) save();
    return n;
  }

  /** Änderung zeitlich richtig einsortieren (Raum-Soll wird rückwirkend eingetragen) */
  function add(e) {
    let i = data.changes.length;
    while (i > 0 && data.changes[i - 1].ts > e.ts) i--;
    data.changes.splice(i, 0, e);
    data.current[e.key] = e.new;
    if (onAdd) onAdd(e);
  }
  const labels = {};
  /**
   * Soll-Temperaturen der Räume. Fensteröffnung senkt bei vielen Thermostaten das Soll kurz ab; deshalb zählt
   * ein neuer Wert erst, wenn er 2 Minuten bei geschlossenem Fenster steht. Eingetragen wird, wann er begann.
   * step() ist die reine Regel, sie gilt für die laufende Abfrage und für das Nachtragen aus dem Verlauf.
   */
  const waiting = new Map();
  function step(cur, wait, key, setpoint, win, ts) {
    if (setpoint == null) return null;                  // Quelle liefert gerade nichts: Wartezeit läuft weiter
    const v = Math.round(setpoint * 10) / 10;
    if (!(key in cur)) { if (!win) cur[key] = v; return null; }
    if (same(cur[key], v)) { wait.delete(key); return null; }
    const w = wait.get(key);
    if (!w || !same(w.v, v)) { wait.set(key, { v, ts, hold: win ? null : ts }); return null; }
    if (win) { w.hold = null; return null; }
    if (w.hold == null) w.hold = ts;
    if (ts - w.hold < ROOM_HOLD_MS) return null;
    const e = { ts: w.ts, key, old: cur[key], new: v };
    cur[key] = v; wait.delete(key);
    return e;
  }
  let roomsReady = false;
  function trackRooms(list, ts) {
    if (!data.baseline || !roomsReady) return 0;
    let n = 0;
    const live = new Set();
    for (const r of list) {
      const key = `raum.${r.id}.soll`; live.add(key); labels[key] = `${r.name} · Raum-Soll`;
      const neu = !(key in data.current), e = step(data.current, waiting, key, r.setpoint, r.window, ts);
      if (neu && key in data.current) { if (!(key in data.baseline.values)) data.baseline.values[key] = data.current[key]; dirty = true; }
      if (e) { add({ ...e, label: labels[key] }); n++; }
    }
    for (const k of waiting.keys()) if (!live.has(k)) waiting.delete(k);
    return done(n);
  }
  /** einmalig: Soll-Änderungen vor Einführung dieses Protokolls aus dem Minutenverlauf nachtragen */
  async function importRooms(days, readDay, names) {
    try {
      if (data.raumVerlauf || !data.baseline) { data.raumVerlauf = true; return; }
      const cur = {}, wait = new Map(), first = {}, found = [];
      for (const d of days) {
        for (const row of readDay(d)) for (const id of Object.keys(names)) {
          const key = `raum.${id}.soll`, v = row.v || {}, was = key in cur, e = step(cur, wait, key, v[`room.${id}.setpoint`], v[`room.${id}.window`] > 0, row.t);
          if (!was && key in cur) first[key] = cur[key];
          if (e) found.push(e);
        }
        await new Promise((r) => setImmediate(r));
      }
      for (const e of found) if (!data.changes.some((c) => c.key === e.key && Math.abs(c.ts - e.ts) < 600000)) add({ ...e, label: `${names[e.key.slice(5, -5)]} · Raum-Soll` });
      for (const [k, v] of Object.entries(cur)) { data.current[k] = v; data.baseline.values[k] = first[k]; }
      data.raumVerlauf = true;
      if (found.length) log(`Einstellungen: ${found.length} frühere Änderung(en) der Raum-Soll-Temperaturen aus dem Verlauf nachgetragen.`);
      archive.trim(data.changes, max); save();
    } catch (e) { log(`Raum-Soll-Temperaturen konnten nicht nachgetragen werden: ${e.message}`); }
    finally { roomsReady = true; }
  }
  /** noch nicht eingetragene Soll-Änderungen */
  const pending2 = () => [...waiting].map(([key, w]) => ({ key, label: labels[key], old: data.current[key], new: w.v, ts: w.ts, fenster: w.hold == null, ab: w.hold == null ? null : w.hold + ROOM_HOLD_MS }));
  function done(n) {
    if (n) { archive.trim(data.changes, max); log(`Einstellungen: ${n} Änderung(en) erkannt.`); }
    if (n || dirty) save();
    return n;
  }
  const lastLabel = (key) => { for (let i = data.changes.length - 1; i >= 0; i--) if (data.changes[i].key === key && data.changes[i].label) return data.changes[i].label; return undefined; };
  function done(n) {
    if (n) { archive.trim(data.changes, max); log(`Einstellungen: ${n} Änderung(en) erkannt.`); }
    if (n || dirty) save();
    return n;
  }

  return {
    track, trackRooms, importRooms, pending: pending2,
    /** Bezeichnung eines Eintrags oder Schlüssels */
    label: (e) => (typeof e === 'string' ? labels[e] || lastLabel(e) || settingLabel(e) : e.label || labels[e.key] || settingLabel(e.key)),
    changes: (limit) => data.changes.slice(-limit).reverse(),
    all: () => archive.all(data.changes),               // einschließlich Archiv
    total: () => data.changes.length + archive.count(),
    current: () => ({ ...data.current }),
    baseline: () => data.baseline,
    rev: () => `${data.changes.length + archive.count()}:${data.changes.length ? data.changes[data.changes.length - 1].ts : 0}`,
    /** wie rev, ändert sich auch mit den wartenden Einträgen (für die Oberfläche) */
    uiRev() { return `${this.rev()}|${pending2().map((p) => `${p.key}${p.new}${p.fenster}`).join()}`; },
  };
}

/* Bezeichnungen der wichtigsten Einstellungen (letzter Teil des Schlüssels) */
const SETTING_LABELS = {
  designtemp: 'Heizkurve: Auslegungstemperatur', offsettemp: 'Heizkurve: Parallelverschiebung', minflowtemp: 'Min. Vorlauftemperatur',
  maxflowtemp: 'Max. Vorlauftemperatur', baseflowtemp: 'Fußpunkt Vorlauf', minexttemp: 'Min. Außentemperatur (Auslegung)',
  building: 'Gebäudeart', damping: 'Dämpfung Außentemperatur', roominfluence: 'Raumeinfluss', roominflfactor: 'Raumeinflussfaktor',
  controlmode: 'Regelungsart', mode: 'Betriebsart', modetype: 'Betriebsart (Typ)', seltemp: 'Raum-Soll', comforttemp: 'Komforttemperatur',
  ecotemp: 'Eco-/Absenktemperatur', manualtemp: 'Manuelle Temperatur', summertemp: 'Sommerschwelle', summermode: 'Sommer-/Winterbetrieb',
  nofrosttemp: 'Frostschutztemperatur', nofrostmode: 'Frostschutzart', reducemode: 'Absenkart', heatingtype: 'Heizungsart',
  hpoperatingmode: 'WP-Betriebsart', hpmode: 'WP-Modus', hpminflowtemp: 'WP min. Vorlauf', program: 'Zeitprogramm',
  tempparmode: 'Heizstab: Bivalenzpunkt (Parallelbetrieb)', auxheaterdelay: 'Heizstab: Verzögerung', auxheateroff: 'Heizstab gesperrt',
  auxheateronly: 'Nur Heizstab', auxheatrmode: 'Heizstab-Modus', auxmaxlimit: 'Heizstab: max. Stufe', auxlimitstart: 'Heizstab: Startstufe',
  maxheatcomp: 'Max. Leistung Verdichter', maxheatheat: 'Max. Heizleistung', maxheat: 'Max. Leistung Warmwasser', hpmaxpower: 'Max. Leistung WP',
  silentmode: 'Silent-Modus', silentfrom: 'Silent ab (min)', silentto: 'Silent bis (min)', mintempsilent: 'Silent bis Außentemp.',
  tempdiffheat: 'Spreizung Heizen', tempdiffcool: 'Spreizung Kühlen', hphystheat: 'Hysterese Heizen', heatingtemp: 'Kessel-/Heiztemperatur',
  comfoff: 'WW Komfort Abschalttemp.', ecooff: 'WW Eco Abschalttemp.', ecoplusoff: 'WW Eco+ Abschalttemp.', tempecoplus: 'WW Eco+ Temp.',
  dhwprio: 'Warmwasser-Vorrang', tempautotemp: 'Raum-Soll vorübergehend (−1 = aus)', hpcooling: 'Kühlen über Wärmepumpe', heatingoff: 'Heizen gesperrt (heatingoff)', poolsettemp: 'Pool-Soll',
  hpin1opt: 'Externer Eingang 1', hpin2opt: 'Externer Eingang 2', hpin3opt: 'Externer Eingang 3', hpin4opt: 'Externer Eingang 4',
  disinfecting: 'Automatische thermische Desinfektion', disinfectiontemp: 'Desinfektionstemperatur', disinfectday: 'Desinfektion Tag', disinfecttime: 'Desinfektion Uhrzeit', settemp: 'WW-Soll (aktiv)',
  seltemplow: 'WW-Soll niedrig', seltempsingle: 'WW-Soll Einmalladung', hyston: 'WW Einschalthysterese', hystoff: 'WW Ausschalthysterese',
  circmode: 'Zirkulationsmodus', burnmaxpower: 'Brenner max. Leistung', burnminpower: 'Brenner min. Leistung', boilhyston: 'Kessel Einschalthysterese',
  boilhystoff: 'Kessel Ausschalthysterese', burnminperiod: 'Brenner Mindestlaufzeit', pumpdelay: 'Pumpennachlauf', valvesettime: 'Mischer-Laufzeit',
  flowtempoffset: 'Vorlauf-Überhöhung', pumpcharacter: 'Pumpenkennlinie', pumpmodmax: 'Pumpe max. Modulation', pumpmodmin: 'Pumpe min. Modulation',
};
function settingLabel(key) {
  const parts = key.split('.');
  const last = parts[parts.length - 1];
  const hc = parts.find((p) => /^hc\d+$/.test(p));
  const dhw = parts.includes('dhw');
  const base = SETTING_LABELS[last] || last;
  return (hc ? hc.toUpperCase() + ' · ' : '') + (dhw && !/^WW|Desinf|Zirk/.test(base) ? 'Warmwasser · ' : '') + base;
}

module.exports = { createSettings, settingLabel };
