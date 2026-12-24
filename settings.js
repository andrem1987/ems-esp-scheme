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
 *     "changes":  [ { ts, key, old, new } ] }
 */

const { createArchive } = require('./archive');
const same = (a, b) => String(a) === String(b);
const clean = (v) => (typeof v === 'number' ? v : v == null ? null : String(v).trim());

function createSettings({ file, max, onAdd, log, fs, path }) {
  const archive = createArchive({ file, keyOf: (e) => `${e.ts}|${e.key}`, log, fs, path });
  let data = { baseline: null, current: {}, changes: [] };
  try {
    const d = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (d && typeof d === 'object') data = { baseline: d.baseline || null, current: d.current || {}, changes: Array.isArray(d.changes) ? d.changes : [] };
  } catch (_) {}
  const pending = new Map();   // key -> Kandidat aus der vorigen Abfrage
  let dirty = false;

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

  return {
    track,
    changes: (limit) => data.changes.slice(-limit).reverse(),
    all: () => archive.all(data.changes),               // einschließlich Archiv
    total: () => data.changes.length + archive.count(),
    current: () => ({ ...data.current }),
    baseline: () => data.baseline,
    rev: () => `${data.changes.length + archive.count()}:${data.changes.length ? data.changes[data.changes.length - 1].ts : 0}`,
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
