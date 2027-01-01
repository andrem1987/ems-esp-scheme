'use strict';
/*
 * Tageswerte und Analyse-Paket.
 * Tageswerte werden aus dem Minutenverlauf berechnet und für abgeschlossene Tage in
 * history/daily.json zwischengespeichert (neu berechnet, wenn sich die Tagesdatei ändert).
 * Das Paket (ZIP) wird beim Download Datei für Datei erzeugt, der Verlauf Tag für Tag.
 */
const { ZipWriter } = require('./zip');
const { dayOf, dayStart, nextDay, isoLocal, isCounter } = require('./history');

const DAILY_VERSION = 3;
const r2 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);
const r1 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);

/* ------------------------------------------------------- Datenwörterbuch */
// Bedeutung und Einheit der normalisierten Werte (Spalten im Verlauf)
const DICT = {
  outdoorTemp: ['Außentemperatur (Fühler am Wärmeerzeuger, ungedämpft)', '°C'],
  outdoorTempDamped: ['Gedämpfte Außentemperatur des Reglers (Grundlage der Heizkurve)', '°C'],
  flowTemp: ['Vorlauftemperatur Wärmeerzeuger (Ist)', '°C'], flowSet: ['Vorlauf-Soll Wärmeerzeuger', '°C'],
  returnTemp: ['Rücklauftemperatur Wärmeerzeuger', '°C'], boilerTemp: ['Kesseltemperatur', '°C'], exhaustTemp: ['Abgastemperatur', '°C'],
  pressure: ['Anlagendruck', 'bar'], burner: ['Brenner an', 'Anteil 0–1'], burnerPower: ['Brennerleistung (Modulation)', '%'],
  flameCurrent: ['Flammenstrom', 'µA'], heatingActive: ['Heizbetrieb aktiv', 'Anteil 0–1'], heatingPump: ['Heizungspumpe an', 'Anteil 0–1'],
  pumpMod: ['Modulation Heizungspumpe', '%'], dhwActive: ['Warmwasser-Zapfung/Betrieb aktiv', 'Anteil 0–1'], dhwCharging: ['Warmwasserladung', 'Anteil 0–1'],
  threeWayValve: ['Umschaltventil auf Warmwasser', 'Anteil 0–1'], dhwTemp: ['Warmwasser-Speicher oben', '°C'], dhwSet: ['Warmwasser-Soll', '°C'],
  dhwCirc: ['Zirkulationspumpe an', 'Anteil 0–1'], tankBottomTemp: ['Speicher unten', '°C'], collectorTemp: ['Solarkollektor', '°C'],
  solarPump: ['Solarpumpe an', 'Anteil 0–1'], solarPumpMod: ['Modulation Solarpumpe', '%'], burnerStarts: ['Brennerstarts (Zähler)', 'Anzahl'],
  burnerMinutes: ['Brennerlaufzeit (Zähler)', 'min'], burnerStartsDhw: ['Brennerstarts Warmwasser (Zähler)', 'Anzahl'],
  burnerMinutesDhw: ['Brennerlaufzeit Warmwasser (Zähler)', 'min'], serviceCode: ['Servicecode', 'Text'], lastCode: ['Letzter Fehlercode', 'Text'],
  hpCompressor: ['Verdichter an', 'Anteil 0–1'], hpActivity: ['Betriebsart Wärmepumpe', 'Text'], hpCompSpeed: ['Verdichter-Drehzahl/Modulation', '%'],
  hpTargetSpeed: ['Verdichter Soll-Drehzahl', '%'], hpPower: ['Thermische Leistung Wärmepumpe', 'kW'], hpElecPower: ['Elektrische Leistungsaufnahme', 'W'],
  hpFlow: ['Vorlauf Wärmepumpe (TC1)', '°C'], hpReturn: ['Rücklauf Wärmepumpe (TC0)', '°C'], condenserTemp: ['Verflüssiger (TC3)', '°C'],
  brineIn: ['Sole Eintritt (vom Erdreich)', '°C'], brineOut: ['Sole Austritt (zum Erdreich)', '°C'], brinePumpSpeed: ['Solepumpe Drehzahl', '%'],
  hpCircSpeed: ['Heizungs-Umwälzpumpe Drehzahl', '%'], flowRate: ['Durchfluss Heizkreis Wärmepumpe', 'l/min'],
  energyTotal: ['Wärme gesamt (Zähler)', 'kWh'], energyHeat: ['Wärme Heizen (Zähler)', 'kWh'], energyDhw: ['Wärme Warmwasser (Zähler)', 'kWh'],
  energyConsTotal: ['Strom gesamt (Zähler, je nach Gerät inkl. Heizstab)', 'kWh'], energyConsComp: ['Strom Verdichter gesamt (Zähler)', 'kWh'],
  energyConsHeat: ['Strom Verdichter Heizen (Zähler)', 'kWh'], energyConsDhw: ['Strom Verdichter Warmwasser (Zähler)', 'kWh'],
  auxEnergy: ['Strom Heizstab gesamt (Zähler)', 'kWh'], auxEnergyHeat: ['Strom Heizstab Heizen (Zähler)', 'kWh'], auxEnergyDhw: ['Strom Heizstab Warmwasser (Zähler)', 'kWh'],
  hpStarts: ['Verdichterstarts gesamt (Zähler)', 'Anzahl'], hpStartsDhw: ['Verdichterstarts Warmwasser (Zähler)', 'Anzahl'],
  compRuntimeHeat: ['Verdichterlaufzeit Heizen (Zähler)', 'min'], compRuntimeDhw: ['Verdichterlaufzeit Warmwasser (Zähler)', 'min'],
  compRuntimeTotal: ['Verdichterlaufzeit gesamt (Zähler)', 'min'],
  hotGas: ['Heißgas', '°C'], auxHeater: ['Heizstab an', 'Anteil 0–1'], auxStep1: ['Heizstab Stufe 1', 'Anteil 0–1'], auxStep2: ['Heizstab Stufe 2', 'Anteil 0–1'],
  auxStep3: ['Heizstab Stufe 3', 'Anteil 0–1'], auxLevel: ['Heizstab Leistungsstufe', '%'], hpCompIn: ['Verdichter Eintritt / Sauggas (TR5)', '°C'],
  hpCompOut: ['Verdichter Austritt / Heißgas (TR6)', '°C'], hpCondIn: ['Verflüssiger Eintritt Gasseite (TR7)', '°C'], hpCondOut: ['Verflüssiger Austritt Flüssigseite (TR3)', '°C'],
  hpEvapIn: ['Verdampfer Eintritt (TR4)', '°C'], hpCompTemp: ['Verdichtertemperatur (TR1)', '°C'], hpLowPTemp: ['Verdampfungstemperatur / Niederdruck (PL1)', '°C'],
  hpHighPTemp: ['Verflüssigungstemperatur / Hochdruck (PH1)', '°C'], hpExpValve: ['Öffnung Expansionsventil', '%'],
  dhwOn: ['Warmwasserbereitung aktiv (abgeleitet: Umschaltventil, Ladung oder Betriebsart)', 'Anteil 0–1'],
  genOn: ['Wärmeerzeuger an (Verdichter oder Brenner, abgeleitet)', 'Anteil 0–1'], auxStage: ['Heizstab-Stufe (abgeleitet, 0–3)', 'Stufe'],
};
const HC_DICT = {
  roomTemp: ['Raumtemperatur am Regler', '°C'], roomSet: ['Raum-Soll', '°C'], mode: ['Betriebsart Heizkreis', 'Text'],
  flowSet: ['Vorlauf-Soll Heizkreis', '°C'], flowTemp: ['Vorlauf Heizkreis (Ist, nach Mischer)', '°C'], pump: ['Heizkreispumpe an', 'Anteil 0–1'],
  valve: ['Mischerstellung', '%'],
};
const ROOM_DICT = { temp: ['Raumtemperatur', '°C'], setpoint: ['Raum-Soll', '°C'], valve: ['Stellantrieb/Ventil offen', 'Anteil 0–1'],
  window: ['Fenster offen', 'Anteil 0–1'], humidity: ['Luftfeuchte', '%'] };

function describe(key, mapping, roomsById) {
  let m;
  if ((m = /^hc\.([^.]+)\.(.+)$/.exec(key))) {
    const c = (mapping.circuits || []).find((x) => x.id === m[1]);
    const d = HC_DICT[m[2]] || [m[2], ''];
    return { bedeutung: `${c ? c.name || c.id : m[1]}: ${d[0]}`, einheit: d[1], quelle: c && c.values && c.values[m[2]] ? c.values[m[2]].join(' | ') : '' };
  }
  if ((m = /^room\.([^.]+)\.(.+)$/.exec(key))) {
    const r = roomsById[m[1]];
    const d = ROOM_DICT[m[2]] || [m[2], ''];
    return { bedeutung: `Raum ${r ? r.name : m[1]}: ${d[0]}`, einheit: d[1], quelle: r && r.sources && r.sources[m[2]] ? `${r.sources[m[2]]} (rooms.json)` : 'rooms.json' };
  }
  if (key.startsWith('raw.')) return { bedeutung: `Rohwert EMS-ESP ${key.slice(4)}`, einheit: '', quelle: key.slice(4) };
  const d = DICT[key] || [key, ''];
  const src = mapping.values && mapping.values[key] ? mapping.values[key].join(' | ') : ['dhwOn', 'genOn', 'auxStage'].includes(key) ? 'abgeleitet' : '';
  return { bedeutung: d[0], einheit: d[1], quelle: src };
}

/* ---------------------------------------------------------- Tageswerte */
function computeDay(day, rows, { now }) {
  const v = (r, k) => (r.v ? r.v[k] : undefined);
  const series = (k) => rows.map((r) => v(r, k)).filter(isNum);
  const keys = new Set();
  for (const r of rows) for (const k of Object.keys(r.v || {})) keys.add(k);
  const has = (k) => keys.has(k);
  const first = (k) => { for (const r of rows) if (isNum(v(r, k))) return v(r, k); return null; };
  const last = (k) => { for (let i = rows.length - 1; i >= 0; i--) if (isNum(v(rows[i], k))) return v(rows[i], k); return null; };
  const diff = (k) => { const a = first(k), b = last(k); return a != null && b != null && b >= a ? b - a : null; };
  const lo = (k) => { const a = rows.map((r) => (r.lo && r.lo[k] != null ? r.lo[k] : v(r, k))).filter(isNum); return a.length ? Math.min(...a) : null; };
  const hi = (k) => { const a = rows.map((r) => (r.hi && r.hi[k] != null ? r.hi[k] : v(r, k))).filter(isNum); return a.length ? Math.max(...a) : null; };
  const frac = (r, k) => (isNum(v(r, k)) ? v(r, k) : null);
  const genKey = has('genOn') ? 'genOn' : has('hpCompressor') ? 'hpCompressor' : has('burner') ? 'burner' : null;
  const dhwOn = (r) => (frac(r, 'dhwOn') ?? 0) >= 0.5;

  const start = dayStart(day), end = dayStart(nextDay(day));
  const minutes = Math.max(1, Math.min(end, now) - start) / 60000;
  const o = { datum: day, minuten: rows.length, vollstaendig_ems_pct: r1(Math.min(100, rows.length / Math.min(1440, minutes) * 100)) };

  o.aussen_mittel = r1(mean(series('outdoorTemp'))); o.aussen_min = r1(lo('outdoorTemp')); o.aussen_max = r1(hi('outdoorTemp'));
  o.aussen_gedaempft_mittel = r1(mean(series('outdoorTempDamped')));

  // Energie: Zählerdifferenz, sonst aus Leistung integriert (jede Minutenzeile = 1 min)
  const integ = (k, f, filt) => { let s = 0, n = 0; for (const r of rows) { const x = v(r, k); if (isNum(x) && (!filt || filt(r))) { s += x * f / 60; n++; } } return n ? s : null; };
  let heat = diff('energyTotal'), heatSrc = heat != null ? 'zaehler' : '';
  let heatH = diff('energyHeat'), heatW = diff('energyDhw');
  if (heat == null && heatH != null && heatW != null) { heat = heatH + heatW; heatSrc = 'zaehler'; }
  if (heat == null && has('hpPower')) { heat = integ('hpPower', 1); heatSrc = 'integriert'; heatH = integ('hpPower', 1, (r) => !dhwOn(r)); heatW = integ('hpPower', 1, dhwOn); }
  let elec = diff('energyConsTotal'), elecSrc = elec != null ? 'zaehler' : '';
  let elecH = diff('energyConsHeat'), elecW = diff('energyConsDhw');
  const elecComp = diff('energyConsComp');
  if (elec == null && elecComp != null) { elec = elecComp + (diff('auxEnergy') || 0); elecSrc = 'zaehler'; }
  if (elec == null && has('hpElecPower')) { elec = integ('hpElecPower', 0.001); elecSrc = 'integriert'; elecH = integ('hpElecPower', 0.001, (r) => !dhwOn(r)); elecW = integ('hpElecPower', 0.001, dhwOn); }
  const aux = diff('auxEnergy'), auxH = diff('auxEnergyHeat'), auxW = diff('auxEnergyDhw');
  Object.assign(o, {
    waerme_kwh: r2(heat), waerme_heizen_kwh: r2(heatH), waerme_ww_kwh: r2(heatW), waerme_quelle: heatSrc,
    strom_kwh: r2(elec), strom_verdichter_heizen_kwh: r2(elecH), strom_verdichter_ww_kwh: r2(elecW),
    strom_heizstab_kwh: r2(aux), strom_heizstab_heizen_kwh: r2(auxH), strom_heizstab_ww_kwh: r2(auxW), strom_quelle: elecSrc,
  });
  const div = (a, b) => (a != null && b != null && b > 0 ? r2(a / b) : null);
  o.az_gesamt = div(heat, elec);
  o.az_heizen_ohne_heizstab = div(heatH, elecH);
  o.az_heizen_mit_heizstab = div(heatH, elecH != null ? elecH + (auxH ?? 0) : null);
  o.az_warmwasser = div(heatW, elecW != null ? elecW + (auxW ?? 0) : null);

  // Starts und Laufzeiten
  let starts = diff('hpStarts') ?? diff('burnerStarts'), startsSrc = starts != null ? 'zaehler' : '';
  if (starts == null && genKey) {
    starts = 0;
    let prev = 0;
    for (const r of rows) { const f = frac(r, genKey) ?? 0; if (f > 0 && prev === 0) starts++; prev = f > 0.999 ? 1 : f > 0 ? 0.5 : 0; }
    startsSrc = 'geschaetzt';
  }
  o.starts = starts; o.starts_ww = diff('hpStartsDhw') ?? diff('burnerStartsDhw'); o.starts_quelle = startsSrc;
  const onMin = genKey ? rows.reduce((s, r) => s + (frac(r, genKey) ?? 0), 0) : null;
  o.laufzeit_h = r2(onMin != null ? onMin / 60 : null);
  o.laufzeit_je_start_min = starts ? r1(onMin / starts) : null;
  o.warmwasser_h = r2(rows.reduce((s, r) => s + (frac(r, 'dhwOn') ?? 0), 0) / 60);
  o.heizstab_h = has('auxHeater') || has('auxStage') ? r2(rows.reduce((s, r) => s + (frac(r, 'auxHeater') ?? ((v(r, 'auxStage') || 0) > 0 ? 1 : 0)), 0) / 60) : null;

  // Vorlauf Ist − Soll, solange der Erzeuger im Heizbetrieb läuft
  const devs = [];
  for (const r of rows) {
    if (!genKey || (frac(r, genKey) ?? 0) < 0.5 || dhwOn(r)) continue;
    if (isNum(v(r, 'flowTemp')) && isNum(v(r, 'flowSet'))) devs.push(v(r, 'flowTemp') - v(r, 'flowSet'));
  }
  o.vorlauf_abw_erzeuger_k = r2(mean(devs));
  // je Heizkreis
  const hcs = [...keys].map((k) => /^hc\.([^.]+)\.(flowSet|valve|pump|flowTemp)$/.exec(k)).filter(Boolean).map((m) => m[1]);
  for (const id of [...new Set(hcs)].sort()) {
    const d = [], mx = [];
    for (const r of rows) {
      const pump = frac(r, `hc.${id}.pump`);
      if (pump != null && pump < 0.5) continue;
      const ft = v(r, `hc.${id}.flowTemp`), fs = v(r, `hc.${id}.flowSet`);
      if (isNum(ft) && isNum(fs)) d.push(ft - fs);
      if (!dhwOn(r) && isNum(v(r, `hc.${id}.valve`))) mx.push(v(r, `hc.${id}.valve`));
    }
    o[`vorlauf_abw_${id}_k`] = r2(mean(d));
    o[`mischer_${id}_pct`] = r1(mean(mx));
  }
  // Räume ohne eigenen Fühler (Ventil über den Thermostat eines anderen Raums): nur Anteil „Ventil offen“
  for (const k of [...keys].sort()) {
    const m = /^room\.([^.]+)\.valve$/.exec(k);
    if (!m || keys.has(`room.${m[1]}.temp`)) continue;
    const va = rows.map((r) => v(r, k)).filter(isNum);
    if (va.length) o[`raum_${m[1]}_ventil_offen_pct`] = r1(va.filter((x) => x > 0.02).length / va.length * 100);
  }
  // je Raum
  const rids = [...new Set([...keys].map((k) => /^room\.([^.]+)\.temp$/.exec(k)).filter(Boolean).map((m) => m[1]))].sort();
  for (const id of rids) {
    const d = []; let below = 0, above = 0, valveOpen = 0, valveN = 0, win = 0, n = 0;
    for (const r of rows) {
      const t = v(r, `room.${id}.temp`), s = v(r, `room.${id}.setpoint`);
      if (isNum(t)) n++;
      if (isNum(t) && isNum(s)) { d.push(t - s); if (t < s - 0.5) below++; if (t > s + 0.5) above++; }
      const va = v(r, `room.${id}.valve`); if (isNum(va)) { valveN++; if (va > 0.02) valveOpen++; }
      const w = v(r, `room.${id}.window`); if (isNum(w)) win += w;
    }
    o[`raum_${id}_abw_k`] = r2(mean(d));
    o[`raum_${id}_unter_h`] = r2(below / 60);
    o[`raum_${id}_ueber_h`] = r2(above / 60);
    o[`raum_${id}_ventil_offen_pct`] = valveN ? r1(valveOpen / valveN * 100) : null;
    o[`raum_${id}_fenster_h`] = r2(win / 60);
    o[`vollstaendig_raum_${id}_pct`] = r1(Math.min(100, n / Math.min(1440, minutes) * 100));
  }
  return o;
}

const DAILY_DESC = {
  datum: ['Kalendertag (lokale Zeit)', ''], minuten: ['Minuten mit Daten', 'min'], vollstaendig_ems_pct: ['Vollständigkeit EMS-ESP-Daten', '%'],
  aussen_mittel: ['Außentemperatur Mittel', '°C'], aussen_min: ['Außentemperatur Minimum', '°C'], aussen_max: ['Außentemperatur Maximum', '°C'],
  aussen_gedaempft_mittel: ['Gedämpfte Außentemperatur Mittel (Heizkurve)', '°C'],
  waerme_kwh: ['Wärme gesamt', 'kWh'], waerme_heizen_kwh: ['Wärme Heizen', 'kWh'], waerme_ww_kwh: ['Wärme Warmwasser', 'kWh'],
  waerme_quelle: ['Quelle der Wärme: zaehler = Differenz der Energiezähler, integriert = aus Leistung', ''],
  strom_kwh: ['Strom gesamt', 'kWh'], strom_verdichter_heizen_kwh: ['Strom Verdichter Heizen', 'kWh'], strom_verdichter_ww_kwh: ['Strom Verdichter Warmwasser', 'kWh'],
  strom_heizstab_kwh: ['Strom Heizstab gesamt', 'kWh'], strom_heizstab_heizen_kwh: ['Strom Heizstab Heizen', 'kWh'], strom_heizstab_ww_kwh: ['Strom Heizstab Warmwasser', 'kWh'],
  strom_quelle: ['Quelle des Stroms (zaehler / integriert)', ''],
  az_gesamt: ['Arbeitszahl gesamt = Wärme / Strom', ''], az_heizen_ohne_heizstab: ['Arbeitszahl Heizen = Wärme Heizen / Strom Verdichter Heizen', ''],
  az_heizen_mit_heizstab: ['Arbeitszahl Heizen inkl. Heizstab = Wärme Heizen / (Strom Verdichter Heizen + Strom Heizstab Heizen)', ''],
  az_warmwasser: ['Arbeitszahl Warmwasser inkl. Heizstab', ''],
  starts: ['Starts Verdichter bzw. Brenner', 'Anzahl'], starts_ww: ['davon für Warmwasser (falls Zähler vorhanden)', 'Anzahl'],
  starts_quelle: ['Quelle der Starts (zaehler / geschaetzt aus Minutenverlauf)', ''], laufzeit_h: ['Laufzeit Verdichter bzw. Brenner', 'h'],
  laufzeit_je_start_min: ['Mittlere Laufzeit je Start', 'min'], warmwasser_h: ['Stunden mit Warmwasserbereitung', 'h'], heizstab_h: ['Stunden mit Heizstab', 'h'],
  vorlauf_abw_erzeuger_k: ['Vorlauf Ist − Soll im Mittel, Erzeuger läuft im Heizbetrieb', 'K'],
};
function dailyDesc(col, roomsById, mapping) {
  if (DAILY_DESC[col]) return DAILY_DESC[col];
  let m;
  const hcName = (id) => { const c = (mapping.circuits || []).find((x) => x.id === id); return c ? c.name || id : id; };
  if ((m = /^vorlauf_abw_(.+)_k$/.exec(col))) return [`${hcName(m[1])}: Vorlauf Ist − Soll im Mittel, Pumpe an`, 'K'];
  if ((m = /^mischer_(.+)_pct$/.exec(col))) return [`${hcName(m[1])}: mittlere Mischerstellung im Heizbetrieb`, '%'];
  if ((m = /^vollstaendig_raum_(.+)_pct$/.exec(col))) return [`Vollständigkeit Raum ${roomsById[m[1]] ? roomsById[m[1]].name : m[1]}`, '%'];
  if ((m = /^raum_(.+)_(abw_k|unter_h|ueber_h|ventil_offen_pct|fenster_h)$/.exec(col))) {
    const n = roomsById[m[1]] ? roomsById[m[1]].name : m[1];
    return {
      abw_k: [`${n}: Ist − Soll im Mittel`, 'K'], unter_h: [`${n}: Stunden mehr als 0,5 K unter Soll`, 'h'],
      ueber_h: [`${n}: Stunden mehr als 0,5 K über Soll`, 'h'], ventil_offen_pct: [`${n}: Anteil der Zeit mit offenem Stellantrieb${roomsById[m[1]] && roomsById[m[1]].thermostat ? ` (Ventil über ${roomsById[m[1]].thermostat})` : ''}`, '%'],
      fenster_h: [`${n}: Stunden mit offenem Fenster`, 'h'],
    }[m[2]];
  }
  return [col, ''];
}

function createAnalysis({ history, fs, path, log }) {
  const cacheFile = path.join(history.dir, 'daily.json');
  let cache = { version: DAILY_VERSION, days: {} };
  try { const c = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); if (c.version === DAILY_VERSION) cache = c; } catch (_) {}
  function saveCache() {
    try { fs.writeFileSync(cacheFile + '.tmp', JSON.stringify(cache)); fs.renameSync(cacheFile + '.tmp', cacheFile); }
    catch (e) { log(`Tageswerte konnten nicht zwischengespeichert werden: ${e.code || e.message}`); }
  }
  /** Tageswerte im Zeitraum (Tage ohne Daten fehlen); heute wird nicht zwischengespeichert */
  function daily(fromDay, toDay) {
    const now = Date.now(), today = dayOf(now), out = [];
    let dirty = false;
    const avail = new Set(history.listDays());
    for (let d = fromDay; d <= toDay; d = nextDay(d)) {
      if (!avail.has(d)) continue;
      const mt = history.dayMtime(d);
      const c = cache.days[d];
      if (d < today && c && c.mtime === mt) { out.push(c.values); continue; }
      const rows = history.rowsOfDay(d, dayStart(d), dayStart(nextDay(d)));
      if (!rows.length) continue;
      const values = computeDay(d, rows, { now });
      if (d < today) { cache.days[d] = { mtime: mt, values }; dirty = true; }
      out.push(values);
    }
    if (dirty) saveCache();
    return out;
  }
  return { daily };
}

/* --------------------------------------------------------------- CSV */
const csvCell = (x) => {
  if (x == null) return '';
  if (typeof x === 'number') return Number.isFinite(x) ? String(x) : '';
  if (typeof x === 'boolean') return x ? '1' : '0';
  const s = String(x);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csvLine = (a) => a.map(csvCell).join(',') + '\n';

/* ------------------------------------------------------ Heizkurve */
/** Wert einer Einstellung zum Zeitpunkt ts (Ausgangsstand + Änderungen, sonst aktueller Wert) */
function settingAt(settings) {
  const base = settings.baseline(), cur = settings.current(), by = {};
  for (const c of settings.all()) (by[c.key] = by[c.key] || []).push(c);
  return (key, ts) => {
    const ch = by[key] || [];
    let x = ch.length ? ch[0].old : cur[key] ?? (base && base.values[key]);
    for (const c of ch) if (c.ts <= ts) x = c.new;
    return x === '' || x == null || !Number.isFinite(Number(x)) ? null : Number(x);
  };
}
const { fitCurve } = require('./curvefit');
/** Prüft je Heizkreis, ob die Gerade durch Fußpunkt (20 °C) und Auslegungstemperatur den berechneten Vorlauf trifft */
function checkCurve(rowsByDay, at, changes) {
  const C = {};
  for (const rows of rowsByDay) for (const r of rows) for (const [k, y] of Object.entries(r.v || {})) {
    const m = /^raw\.thermostat\.(hc\d+)\.targetflowtemp$/.exec(k);
    const td = r.v.outdoorTempDamped;
    if (!m || !isNum(y) || y <= 0 || !isNum(td)) continue;
    const id = m[1], p = `thermostat.${id}.`;
    const foot = at(p + 'baseflowtemp', r.t), des = at(p + 'designtemp', r.t), tmin = at('thermostat.minexttemp', r.t), max = at(p + 'maxflowtemp', r.t);
    if (foot == null || des == null || tmin == null || tmin >= 20) continue;
    // kurz nach einer Änderung hat der Regler den neuen Wert evtl. noch nicht verrechnet
    if (changes.some((c) => r.t >= c.ts - 120000 && r.t < c.ts + 600000 && (c.key.startsWith(p) || c.key === 'thermostat.minexttemp'))) continue;
    let soll = foot + (des - foot) * (20 - td) / (20 - tmin);
    if (max) soll = Math.min(soll, max);
    const o = C[id] = C[id] || { id, n: 0, hit: 0, lo: Infinity, hi: -Infinity, sum: 0, samples: [] };
    o.n++; if (Math.abs(soll - y) <= 0.6) o.hit++;    // Regler rundet auf ganze Grad
    o.samples.push({ ta: td, y: y - (at(p + 'offsettemp', r.t) || 0), fuss: foot, des, tmin, max });
    o.sum += y - soll; o.lo = Math.min(o.lo, td); o.hi = Math.max(o.hi, td);
    Object.assign(o, { foot, des, tmin, max, offset: at(p + 'offsettemp', r.t), infl: at(p + 'roominfluence', r.t) });
  }
  for (const o of Object.values(C)) { o.fit = fitCurve(o.samples, 600); delete o.samples; }
  return Object.values(C);
}
function curveText(list) {
  const f1 = (x) => String(Math.round(x * 10) / 10);
  const out = ['## Heizkurve', '',
    'Vermutete Formel für die berechnete Vorlauftemperatur (`raw.thermostat.<hc>.targetflowtemp`), aus Messwerten abgeleitet und nicht vom Hersteller bestätigt:', '',
    '`Vorlauf-Soll = Fußpunkt + (Auslegungstemperatur − Fußpunkt) × (20 − gedämpfte Außentemperatur) ÷ (20 − min. Außentemperatur)`', '',
    '- Schlüssel: Fußpunkt `thermostat.<hc>.baseflowtemp` (Vorlauf bei +20 °C), Auslegungstemperatur `thermostat.<hc>.designtemp` (Vorlauf bei `thermostat.minexttemp`), gedämpfte Außentemperatur `outdoorTempDamped`; begrenzt durch `thermostat.<hc>.maxflowtemp`.',
    '- Parallelverschiebung (`offsettemp`) und Raumeinfluss (`roominfluence`) sind in der Formel nicht enthalten.'];
  if (!list.length) return [...out, '- Prüfung: nicht möglich, im Zeitraum fehlen die nötigen Werte.', ''];
  for (const o of list) {
    const pct = Math.floor(o.hit / o.n * 1000) / 10, ok = pct >= 95, wide = o.hi - o.lo >= 8;
    out.push(`- Prüfung ${o.id} an diesem Zeitraum: ${pct} % von ${o.n} Minutenwerten auf ±0,6 K getroffen (mittlere Abweichung ${f1(o.sum / o.n)} K), gedämpfte Außentemperatur ${f1(o.lo)} bis ${f1(o.hi)} °C. Werte zuletzt: Fußpunkt ${o.foot} °C, Auslegung ${o.des} °C bei ${o.tmin} °C${o.max ? `, Maximum ${o.max} °C` : ''}. `
      + (!ok ? o.fit && o.fit.angepasst ? '**Die Gerade passt hier nur ungefähr**, die angepasste Formel in der nächsten Zeile verwenden.' : '**Die Formel passt hier nicht zuverlässig** – nicht zum Vorausberechnen verwenden (andere Regelungsart, Verschiebung oder Raumeinfluss möglich).'
        : wide ? 'Die Formel passt.' : 'Die Formel passt, ist aber nur in diesem schmalen Temperaturbereich geprüft.')
      + (o.offset || o.infl ? ` Achtung: Parallelverschiebung ${o.offset ?? 0}, Raumeinfluss ${o.infl ?? 0} sind eingestellt.` : ''));
    if (o.fit && o.fit.angepasst) out.push(`- Angepasste Formel ${o.id}: \`Vorlauf-Soll = F + (Auslegungstemperatur − F) × ((20 − gedämpfte Außentemperatur) ÷ (20 − min. Außentemperatur)) ^ ${o.fit.p}\` mit F = ${o.foot + o.fit.d} °C. Sie trifft ${f1(o.fit.treffer)} % der Minutenwerte auf ±0,6 K. Nur aus den Messwerten dieses Zeitraums bestimmt: Außerhalb von ${f1(o.fit.von)} bis ${f1(o.fit.bis)} °C ist sie geschätzt, F und Exponent haben keine gesicherte physikalische Bedeutung.`);
  }
  out.push('- Wirkung von Änderungen, solange die Formel passt: Die Auslegungstemperatur wirkt vor allem bei Kälte, der Fußpunkt vor allem bei mildem Wetter.', '');
  return out;
}

/* ---------------------------------------------------------- Paket */
/**
 * ctx: { history, analysis, settings, profile, rooms, events, dhwLog, mapping, version, emsInfo, state }
 * range: { from, to, fromDay, toDay }, step in Sekunden
 */
async function writePackage(out, ctx, range, step) {
  const { history, analysis, mapping } = ctx;
  const zip = new ZipWriter(out);
  const roomsExport = ctx.rooms.exportRooms();
  const roomsById = Object.fromEntries(roomsExport.map((r) => [r.id, r]));
  const days = [];
  for (let d = range.fromDay; d <= range.toDay; d = nextDay(d)) days.push(d);
  const inRange = (ts) => ts >= range.from && ts < range.to;
  const ems = await ctx.emsInfo().catch(() => ({}));

  // 1. Durchlauf: Spalten und Typen des Verlaufs ermitteln (Tag für Tag, nichts bleibt im Speicher)
  const types = {};      // key -> num | sw | cnt | str
  const withRange = new Set();
  for (const d of days) {
    for (const r of history.rowsOfDay(d, range.from, range.to)) {
      const sw = new Set(r.s || []);
      for (const [k, x] of Object.entries(r.v || {})) {
        if (types[k]) continue;
        types[k] = sw.has(k) ? 'sw' : typeof x === 'string' ? 'str' : isCounter(k) ? 'cnt' : 'num';
      }
      for (const k of Object.keys(r.lo || {})) withRange.add(k);
    }
  }
  const plantKeys = Object.keys(types).filter((k) => !k.startsWith('room.')).sort((a, b) => {
    const g = (k) => (k.startsWith('raw.') ? 2 : k.startsWith('hc.') ? 1 : 0);
    return g(a) - g(b) || a.localeCompare(b);
  });
  const roomIds = [...new Set(Object.keys(types).filter((k) => k.startsWith('room.')).map((k) => k.split('.')[1]))].sort();
  const verlaufCols = ['zeit', 'abfragen'];
  const colDesc = [];
  for (const k of plantKeys) {
    const d = describe(k, mapping, roomsById);
    const agg = { num: 'Mittelwert', sw: 'Anteil „an“ im Intervall (0–1)', cnt: 'letzter Zählerstand im Intervall', str: 'letzter Wert im Intervall' }[types[k]];
    verlaufCols.push(k); colDesc.push([k, d.bedeutung, d.einheit, d.quelle, agg]);
    if (types[k] === 'num' && withRange.has(k)) {
      verlaufCols.push(k + '_min', k + '_max');
      colDesc.push([k + '_min', d.bedeutung + ' – Minimum', d.einheit, d.quelle, 'Minimum der Abfragen im Intervall']);
      colDesc.push([k + '_max', d.bedeutung + ' – Maximum', d.einheit, d.quelle, 'Maximum der Abfragen im Intervall']);
    }
  }

  // Heizkurve gegen die aufgezeichneten Werte prüfen
  const curve = checkCurve((function* () { for (const d of days) yield history.rowsOfDay(d, range.from, range.to); })(), settingAt(ctx.settings),
    ctx.settings.all().filter((c) => /\.(baseflowtemp|designtemp|minexttemp|maxflowtemp|offsettemp)$/.test(c.key)));

  // Tageswerte
  const daily = analysis.daily(range.fromDay, range.toDay);
  const dailyCols = [];
  for (const row of daily) for (const k of Object.keys(row)) if (!dailyCols.includes(k)) dailyCols.push(k);

  // Lücken
  const gaps = [];
  const avail = new Set(history.listDays());
  let gapStart = null, gapEnd = null;
  const closeGap = () => { if (gapStart) gaps.push(gapStart === gapEnd ? `${gapStart}: keine Daten` : `${gapStart} bis ${gapEnd}: keine Daten`); gapStart = gapEnd = null; };
  for (const d of days) {
    if (!avail.has(d)) { if (!gapStart) gapStart = d; gapEnd = d; continue; }
    closeGap();
    const row = daily.find((x) => x.datum === d);
    if (row && row.vollstaendig_ems_pct != null && row.vollstaendig_ems_pct < 90) gaps.push(`${d}: EMS-ESP nur ${row.vollstaendig_ems_pct} % vollständig`);
    if (row) for (const id of roomIds) {
      const p = row[`vollstaendig_raum_${id}_pct`];
      if (p != null && p < 90) gaps.push(`${d}: Raum ${roomsById[id] ? roomsById[id].name : id} nur ${p} % vollständig`);
    }
  }
  closeGap();

  const kosten = ctx.tariff ? daily.map((d) => [d, ctx.tariff.dayCost(d.datum, d)]).filter(([, k]) => k) : [];
  const files = [
    ['README.md', 'Diese Beschreibung mit Datenwörterbuch'],
    ['anlage.json', 'Steckbrief, aktuelle Einstellungen, Heizkreise, Räume (ohne Zugangsdaten)'],
    ['einstellungen_aenderungen.csv', 'Änderungen an Einstellungen der Heizung und an den Soll-Temperaturen der Räume, mit altem und neuem Wert'],
    ['notizen.csv', 'Notizen mit Zeitstempel (z. B. „Auslegung 42 → 40“, „Kaminofen an“)'],
    ['tageswerte.csv', 'Kennzahlen je Tag'],
    ['verlauf.csv', `Anlage im Raster von ${step / 60} Minuten`],
    ['raeume.csv', 'Raumwerte im Langformat'],
    ['schaltprotokoll.csv', 'Schaltvorgänge mit abgeleiteter Ursache und Datengrundlage; auch Störungen und Start/Stopp der thermischen Desinfektion'],
    ['warmwasser.csv', 'Warmwasserladungen'],
    ['meldungen.csv', 'Meldungen der App (Störungen, Heizstab, zu kalte Räume, Desinfektion, fehlende Daten)'],
    ...(kosten.length ? [['stromkosten.csv', 'Stromverbrauch der Wärmepumpe, Preis und Kosten je Tag']] : []),
  ];

  /* README */
  const dev = ems.devices && ems.devices.length ? ems.devices.map((d) => `${d.type}${d.name ? ` (${d.name})` : ''}`).join(', ') : (ctx.state.devices || []).join(', ');
  const tbl = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map((x) => String(x ?? '').replace(/\|/g, '\\|')).join(' | ')} |`)].join('\n');
  const readme = [
    '# Heizungs-Analyse-Paket', '',
    'Dieses Paket enthält die Betriebsdaten einer Heizungsanlage (über EMS-ESP ausgelesen) zur Optimierung der Einstellungen,',
    'vor allem Heizkurve, Heizstab, Takten und Warmwasser. Es ist so aufgebaut, dass es ohne Rückfragen ausgewertet werden kann.', '',
    '## Eckdaten', '',
    `- Zeitraum: ${range.fromDay} bis ${range.toDay} (lokale Zeit, ${isoLocal(range.from)} bis ${isoLocal(range.to)}, Ende exklusiv)`,
    `- Raster des Verlaufs: ${step} s (${step / 60} min)`,
    `- Erstellt: ${isoLocal(Date.now())}`,
    `- App: EMS-ESP Heizungs-Schema ${ctx.version}${ctx.demo ? ' (DEMO-Modus, simulierte Daten)' : ''}`,
    `- EMS-ESP-Version: ${ems.version || 'unbekannt'}`,
    `- Erkannte Geräte: ${dev || 'unbekannt'}`,
    `- Wärmeerzeuger: ${ctx.state.values && ctx.state.values.hpCompressor != null ? 'Wärmepumpe' : ctx.state.values && ctx.state.values.burner != null ? 'Kessel (Brenner)' : 'unbekannt'}`,
    `- Heizkreise: ${(ctx.state.circuits || []).map((c) => {
      const p = (ctx.profile.getProfile().heizkreise || []).find((h) => h.id === c.id);
      const vt = p && p.verteilung ? { fussboden: 'Fußboden', heizkoerper: 'Heizkörper', gemischt: 'Fußboden + Heizkörper' }[p.verteilung] || p.verteilung : c.type === 'floor' ? 'Fußboden' : 'Heizkörper';
      return `${c.id} „${(p && p.name) || c.name}“ (${vt}${c.mixed ? ', gemischt' : ''}${p && p.einzelraumregelung ? ', Einzelraumregelung' : ''})`;
    }).join('; ') || 'keine erkannt'}`,
    `- Räume mit externen Daten: ${roomsExport.length ? roomsExport.map((r) => `${r.id} „${r.name}“${r.circuit ? ` (${r.circuit}${r.lead ? ', Führungsraum' : ''})` : ''}${r.thermostat ? ` – kein eigener Thermostat, Ventil über ${r.thermostat}` : ''}`).join('; ') : 'keine'}`,
    ...(() => {
      // Thermostat-Gruppen: welche Räume hängen an welchem Thermostat
      const byT = {};
      for (const r of roomsExport) if (r.thermostat) (byT[r.thermostat] = byT[r.thermostat] || []).push(r);
      const name = (id) => { const x = roomsExport.find((r) => r.id === id); return x ? `${x.name} (${x.id})` : id; };
      const sumA = (id) => [roomsExport.find((r) => r.id === id), ...(byT[id] || [])].reduce((a, r) => a + ((r && r.area) || 0), 0);
      return Object.keys(byT).length
        ? ['- Thermostat-Gruppen (ein Thermostat steuert die Ventile mehrerer Räume):', ...Object.keys(byT).map((t) => `  - ${name(t)} → ${byT[t].map((r) => `${r.name} (${r.id}${r.area != null ? `, ${r.area} m²` : ''})`).join(', ')}${sumA(t) ? `; zusammen ${Math.round(sumA(t) * 10) / 10} m²` : ''}`)]
        : [];
    })(), '',
    '## Dateien', '', tbl(['Datei', 'Inhalt'], files), '',
    '## Formate', '',
    '- CSV: Trennzeichen Komma, Dezimalpunkt, UTF-8, erste Zeile Spaltennamen, leere Zelle = kein Wert.',
    '- Zeit: ISO 8601 mit Zeitzonen-Versatz (lokale Zeit der Anlage). Eine Zeile im Verlauf beschreibt das Intervall ab diesem Zeitpunkt.',
    '- Schaltwerte (an/aus) sind als Anteil „an“ im Intervall angegeben (0 = immer aus, 1 = immer an).',
    '- Zählerstände (Energie, Starts, Laufzeiten) sind der letzte Stand im Intervall; Verbrauch = Differenz zweier Zeilen.', '',
    '## Hinweise zur Auswertung', '',
    '- Die Heizkurve rechnet über die **gedämpfte** Außentemperatur des Reglers (`outdoorTempDamped`), nicht über den Momentanwert (`outdoorTemp`). Für die Bewertung der Heizkurve `outdoorTempDamped` gegen `flowSet` bzw. `hc.<id>.flowSet` auftragen.',
    '- Bei Wärmepumpen ist der Vorlauf-Soll des Erzeugers (`flowSet`) während der Warmwasserbereitung (`dhwOn`) der Warmwasser-Vorlauf, nicht der Heizvorlauf. Für Heizkurven-Auswertungen Intervalle mit `dhwOn` > 0 ausschließen.',
    '- Takten: `genOn` zeigt Verdichter bzw. Brenner an; Starts über den Zähler `hpStarts`/`burnerStarts` (Differenz) oder über Wechsel von `genOn`. Kurze Laufzeiten je Start (siehe `tageswerte.csv`) deuten auf Takten hin.',
    '- Heizstab: `auxHeater`/`auxStage` und die Heizstab-Stromzähler. Der Bivalenzpunkt steht in `anlage.json` unter den Einstellungen (`boiler.tempparmode`), Änderungen in `einstellungen_aenderungen.csv`.',
    '- Ob der Wärmezähler der Wärmepumpe die Wärme des Heizstabs enthält, hängt vom Gerät ab. Die Arbeitszahl wird deshalb mit und ohne Heizstab-Strom angegeben.',
    '- Energiezähler von EMS-ESP sind oft ganzzahlige kWh. Kurze Zeiträume ergeben deshalb grobe Werte; Tageswerte sind belastbarer.',
    '- Die Ursachen im Schaltprotokoll sind aus den Messwerten abgeleitet, nicht von der Regelung gemeldet.',
    '- Räume mit `thermostat` in `anlage.json` → `raeume` haben keinen eigenen Fühler: In `raeume.csv` sind `ist_c`, `soll_c` und `feuchte_pct` leer, `ventil_anteil` ist die Stellung des steuernden Thermostats. In `tageswerte.csv` haben sie nur `ventil_offen_pct` (ebenfalls vom steuernden Thermostat). Ihre Wärme kommt aus demselben Ventilkreis, ihre Temperatur ist unbekannt.',
    '- `anlage.json` → `raeume`: `area` Fläche in m², `circuit` Heizkreis, `lead` Führungsraum, `thermostat` Kennung des Raums, dessen Thermostat das Ventil steuert (leer = eigener Thermostat), `heizlast_w`/`norm_innen_c`/`kreise` optionale Angaben für den hydraulischen Abgleich, `sources` Herkunft der Werte (ohne Adressen).',
    '- Notizen (`notizen.csv`) erklären Sondersituationen (Urlaub, Kaminofen, Änderungen), Einstellungsänderungen stehen mit Zeitpunkt in `einstellungen_aenderungen.csv`.', '',
    ...curveText(curve),
    '## Bekannte Lücken', '',
    ...(gaps.length ? gaps.map((g) => `- ${g}`) : ['- keine (alle Tage mit mindestens 90 % Vollständigkeit)']), '',
    '## Datenwörterbuch', '',
    '### verlauf.csv', '',
    tbl(['Spalte', 'Bedeutung', 'Einheit', 'Quellschlüssel (EMS-ESP)', 'Aggregation'], [
      ['zeit', 'Beginn des Intervalls', 'ISO 8601', '', ''], ['abfragen', 'Anzahl der Abfragen im Intervall (0 = keine Daten)', 'Anzahl', '', 'Summe'], ...colDesc]),
    '', '### raeume.csv (Langformat: eine Zeile je Zeit und Raum)', '',
    tbl(['Spalte', 'Bedeutung', 'Einheit', 'Quelle', 'Aggregation'], [
      ['zeit', 'Beginn des Intervalls', 'ISO 8601', '', ''], ['raum_id', 'Kennung des Raums (siehe anlage.json → raeume)', '', 'rooms.json', ''],
      ['raum', 'Name des Raums', '', 'rooms.json', ''], ['ist_c', 'Raumtemperatur', '°C', 'temp', 'Mittelwert'],
      ['soll_c', 'Raum-Soll', '°C', 'setpoint', 'Mittelwert'], ['ventil_anteil', 'Stellantrieb offen (0–1); bei Räumen ohne eigenen Thermostat der des steuernden Raums', 'Anteil', 'valve', 'Mittelwert'],
      ['fenster_anteil', 'Fenster offen', 'Anteil 0–1', 'window', 'Anteil „offen“ im Intervall'], ['feuchte_pct', 'Luftfeuchte', '%', 'humidity', 'Mittelwert']]),
    '', '### tageswerte.csv', '',
    tbl(['Spalte', 'Bedeutung', 'Einheit'], dailyCols.map((c) => { const d = dailyDesc(c, roomsById, mapping); return [c, d[0], d[1]]; })),
    '', '### einstellungen_aenderungen.csv', '',
    tbl(['Spalte', 'Bedeutung'], [['zeit', 'Zeitpunkt der Änderung (erkannt bei der Abfrage, entprellt über zwei Abfragen)'], ['schluessel', 'EMS-ESP-Schlüssel; `raum.<id>.soll` = Soll-Temperatur eines Raums (zählt, wenn sie 2 Minuten bei geschlossenem Fenster steht)'],
      ['bezeichnung', 'Bezeichnung'], ['alt', 'alter Wert'], ['neu', 'neuer Wert']]),
    '', '### notizen.csv', '', tbl(['Spalte', 'Bedeutung'], [['zeit', 'Zeitpunkt, auf den sich die Notiz bezieht'], ['text', 'Notiz']]),
    '', '### schaltprotokoll.csv', '',
    tbl(['Spalte', 'Bedeutung'], [['zeit', 'Zeitpunkt (erkannt bei der Abfrage)'], ['komponente', 'Kompressor, Pumpe, Ventil …'], ['gruppe', 'gen | aux | pump | valve | mode | fault (Störung)'],
      ['aktion', 'Start/Stopp, geöffnet/geschlossen, Stufe, Wechsel'], ['ursache', 'aus den Messwerten abgeleitete Ursache'], ['datengrundlage', 'Messwerte zum Schaltzeitpunkt, „Name: Wert“ durch „ | “ getrennt']]),
    '', '### warmwasser.csv', '',
    tbl(['Spalte', 'Bedeutung', 'Einheit'], [['start', 'Beginn der Ladung', 'ISO 8601'], ['ende', 'Ende der Ladung', 'ISO 8601'], ['dauer_s', 'Dauer', 's'],
      ['temp_vorher_c', 'Speichertemperatur zu Beginn', '°C'], ['temp_nachher_c', 'Speichertemperatur am Ende', '°C'], ['soll_c', 'Warmwasser-Soll', '°C'],
      ['vorlauf_max_c', 'höchster Vorlauf während der Ladung', '°C'], ['waerme_kwh', 'Wärme (aus Leistung integriert, sonst Zähler)', 'kWh'],
      ['strom_kwh', 'Strom (aus Leistung integriert, sonst Zähler)', 'kWh'], ['arbeitszahl', 'Wärme / Strom', ''], ['heizstab_min', 'Minuten mit Heizstab', 'min'],
      ['starts', 'Starts des Erzeugers während der Ladung', 'Anzahl'], ['aussen_c', 'Außentemperatur zu Beginn', '°C']]),
    '', '### meldungen.csv', '', tbl(['Spalte', 'Bedeutung'], [['zeit', 'Zeitpunkt der Meldung'], ['art', 'stoerung | heizstab | raum_kalt | desinfektion | daten'], ['meldung', 'Überschrift'], ['text', 'Einzelheiten (bei „daten“ leer)'], ['wichtig', '1 = wichtig']]),
    ...(kosten.length ? ['', '### stromkosten.csv', '',
      tbl(['Spalte', 'Bedeutung', 'Einheit'], [['datum', 'Kalendertag', ''], ['strom_kwh', 'Strom der Wärmepumpe (wie tageswerte.csv), ohne Haushaltsstrom', 'kWh'], ['preis_ct_kwh', 'Arbeitspreis', 'ct/kWh'], ['kosten_eur', 'Kosten ohne Grundgebühr', '€'],
        ['preisquelle', 'rechnung = eingetragener Rechnungspreis, tibber = Monatsabrechnung laut Tibber, mittel = Mittel der Stundenpreise des Monats, mittel_korrigiert = dieses Mittel mit der Abweichung früherer Rechnungen, vormonat = Preis des Vormonats (gilt in den ersten 7 Tagen des laufenden Monats), stunde/viertelstunde = Verbrauch × Preis je Stunde, tagesmittel, fest', ''],
        ['vorlaeufig', '1 = Preis steht noch nicht endgültig fest', '']])] : []),
    '', '## Datenschutz', '',
    'Das Paket enthält keine IP-Adressen, Hostnamen, Zugangsdaten oder Tokens. Koordinaten sind auf zwei Nachkommastellen gerundet.', '',
  ].join('\n');
  await zip.addFile('README.md', readme);

  /* anlage.json */
  const prof = ctx.profile.getProfile();
  if (prof.standort) { for (const k of ['lat', 'lon']) if (prof.standort[k] != null) prof.standort[k] = Math.round(prof.standort[k] * 100) / 100; }
  const curSet = ctx.settings.current();
  const anlage = {
    erstellt: isoLocal(Date.now()), zeitraum: { von: range.fromDay, bis: range.toDay }, app_version: ctx.version, ems_esp_version: ems.version || null,
    geraete: ems.devices && ems.devices.length ? ems.devices : (ctx.state.devices || []).map((t) => ({ type: t })),
    steckbrief: prof,
    einstellungen_aktuell: Object.fromEntries(Object.keys(curSet).sort().map((k) => [k, curSet[k]])),
    einstellungen_ausgangsstand: ctx.settings.baseline() ? { zeit: isoLocal(ctx.settings.baseline().ts), werte: ctx.settings.baseline().values } : null,
    heizkreise: (mapping.circuits || []).filter((c) => c && c.enabled !== false).map((c) => {
      const live = (ctx.state.circuits || []).find((x) => x.id === c.id);
      return { id: c.id, name: c.name || c.id, typ: c.type || null, gemischt: live ? live.mixed : c.mixed ?? null, erkannt: !!live, werte: c.values || {} };
    }),
    raeume: roomsExport,
    zieltemperatur_c: ctx.config ? ctx.config.get().ziel : null,
    zuordnung_werte: mapping.values,
  };
  await zip.addFile('anlage.json', JSON.stringify(anlage, null, 2));

  /* Einstellungen, Notizen */
  const lab = ctx.settingLabel;
  await zip.addFile('einstellungen_aenderungen.csv', csvLine(['zeit', 'schluessel', 'bezeichnung', 'alt', 'neu'])
    + ctx.settings.all().filter((e) => inRange(e.ts)).map((e) => csvLine([isoLocal(e.ts), e.key, lab(e), e.old, e.new])).join(''));
  await zip.addFile('notizen.csv', csvLine(['zeit', 'text'])
    + ctx.profile.notes().filter((n) => inRange(n.ts)).sort((a, b) => a.ts - b.ts).map((n) => csvLine([isoLocal(n.ts), n.text])).join(''));

  /* Tageswerte */
  await zip.addFile('tageswerte.csv', csvLine(dailyCols) + daily.map((r) => csvLine(dailyCols.map((c) => r[c]))).join(''));

  /* Verlauf (Tag für Tag erzeugt) */
  async function* verlauf() {
    yield csvLine(verlaufCols);
    for (const d of days) {
      const rows = history.bucket(history.rowsOfDay(d, range.from, range.to), step);
      let buf = '';
      for (const r of rows) {
        const line = [isoLocal(r.t), r.n];
        for (const k of plantKeys) {
          line.push(r.v[k]);
          if (types[k] === 'num' && withRange.has(k)) line.push(r.lo ? r.lo[k] : null, r.hi ? r.hi[k] : null);
        }
        buf += csvLine(line);
      }
      if (buf) yield buf;
    }
  }
  await zip.addFile('verlauf.csv', verlauf());

  /* Räume (Langformat) */
  async function* raeume() {
    yield csvLine(['zeit', 'raum_id', 'raum', 'ist_c', 'soll_c', 'ventil_anteil', 'fenster_anteil', 'feuchte_pct']);
    if (!roomIds.length) return;
    for (const d of days) {
      const rows = history.bucket(history.rowsOfDay(d, range.from, range.to), step);
      let buf = '';
      for (const r of rows) {
        for (const id of roomIds) {
          const g = (f) => r.v[`room.${id}.${f}`];
          if ([g('temp'), g('setpoint'), g('valve'), g('window'), g('humidity')].every((x) => x == null)) continue;
          buf += csvLine([isoLocal(r.t), id, roomsById[id] ? roomsById[id].name : id, g('temp'), g('setpoint'), g('valve'), g('window'), g('humidity')]);
        }
      }
      if (buf) yield buf;
    }
  }
  await zip.addFile('raeume.csv', raeume());

  /* Bestehende Protokolle im Maschinenformat */
  await zip.addFile('schaltprotokoll.csv', csvLine(['zeit', 'komponente', 'gruppe', 'aktion', 'ursache', 'datengrundlage'])
    + ctx.events.all().filter((e) => inRange(e.ts)).map((e) => csvLine([isoLocal(e.ts), e.name, e.group, e.action, e.reason,
      (e.basis || []).map((b) => `${b.l}: ${b.v}`).join(' | ')])).join(''));
  await zip.addFile('warmwasser.csv', csvLine(['start', 'ende', 'dauer_s', 'temp_vorher_c', 'temp_nachher_c', 'soll_c', 'vorlauf_max_c', 'waerme_kwh', 'strom_kwh', 'arbeitszahl', 'heizstab_min', 'starts', 'aussen_c'])
    + ctx.dhwLog().filter((e) => inRange(e.start)).map((e) => csvLine([isoLocal(e.start), isoLocal(e.end), e.dur, e.tStart, e.tEnd, e.set, e.maxFlow, e.heat, e.elec, e.cop, e.auxMin, e.starts, e.outdoor])).join(''));

  // Verbindungsfehler können Adressen enthalten: Text der Art „daten“ weglassen
  await zip.addFile('meldungen.csv', csvLine(['zeit', 'art', 'meldung', 'text', 'wichtig'])
    + (ctx.notices ? ctx.notices() : []).filter((e) => inRange(e.ts)).map((e) => csvLine([isoLocal(e.ts), e.art, e.titel, e.art === 'daten' ? '' : e.text, !!e.wichtig])).join(''));
  if (kosten.length) await zip.addFile('stromkosten.csv', csvLine(['datum', 'strom_kwh', 'preis_ct_kwh', 'kosten_eur', 'preisquelle', 'vorlaeufig'])
    + kosten.map(([d, k]) => csvLine([d.datum, d.strom_kwh, k.ct, k.eur, k.quelle, !!k.vorlaeufig])).join(''));

  await zip.finish();
}

module.exports = { settingAt, describe, DAILY_VERSION, createAnalysis, writePackage, computeDay, dailyDesc };
