'use strict';
/*
 * Schaltprotokoll: erkennt, wann Kompressor/Brenner, Heizstab, Pumpen, Ventile und Mischer
 * schalten, und hält zu jedem Schaltvorgang fest,
 *   - welche Ursache sich aus den Daten ableiten lässt und
 *   - auf welchen Messwerten diese Ableitung beruht (Momentaufnahme zum Schaltzeitpunkt).
 * EMS-ESP liefert keine Begründungen der Regelung – die Ursache wird aus den Werten abgeleitet
 * und ist entsprechend gekennzeichnet.
 */

const f = (x, d = 1) => (x == null || !Number.isFinite(Number(x)) ? null : Number(x).toFixed(d).replace('.', ','));
const t = (x) => (f(x) == null ? '–' : `${f(x)} °C`);
const has = (...xs) => xs.every((x) => x != null && Number.isFinite(Number(x)));

const ACT = { none: 'Bereit', heating: 'Heizen', 'hot water': 'Warmwasser', cooling: 'Kühlen', pool: 'Pool', defrost: 'Abtauen' };
const actName = (a) => (a == null || a === '' ? null : ACT[String(a).toLowerCase()] || String(a));

// Bezeichnung + Einheit der Werte, die als Datengrundlage gespeichert werden
const LABEL = {
  outdoorTemp: ['Außen', '°C'], flowTemp: ['Vorlauf', '°C'], flowSet: ['Vorlauf-Soll', '°C'], returnTemp: ['Rücklauf', '°C'],
  dhwTemp: ['Speicher', '°C'], dhwSet: ['Warmwasser-Soll', '°C'], tankBottomTemp: ['Speicher unten', '°C'],
  collectorTemp: ['Kollektor', '°C'], hpActivity: ['Betriebsart', ''], hpCompSpeed: ['Verdichter', '%'],
  brineIn: ['Sole ein', '°C'], brineOut: ['Sole aus', '°C'], hpPower: ['Wärmeleistung', 'kW'], hpElecPower: ['el. Leistung', 'W'],
  hpCircSpeed: ['Heizungspumpe', '%'], pumpMod: ['Heizungspumpe', '%'], brinePumpSpeed: ['Solepumpe', '%'],
  boilerTemp: ['Kesseltemperatur', '°C'], burnerPower: ['Brennerleistung', '%'], solarPumpMod: ['Solarpumpe', '%'],
};
const HC_LABEL = { roomTemp: ['Raum', '°C'], roomSet: ['Raum-Soll', '°C'], flowTemp: ['Vorlauf Kreis', '°C'],
  flowSet: ['Vorlauf-Soll Kreis', '°C'], valve: ['Mischer', '%'], mode: ['Modus', ''] };

function fmtVal(v, unit) {
  if (v == null || v === '') return null;
  if (typeof v === 'boolean') return v ? 'an' : 'aus';
  if (typeof v === 'number') return `${f(v, unit === '%' || unit === 'W' ? 0 : 1)}${unit ? ' ' + unit : ''}`;
  return String(v);
}
function basisOf(v, keys, c, ckeys, extra) {
  const out = [];
  for (const k of keys) {
    const L = LABEL[k]; if (!L) continue;
    const val = k === 'hpActivity' ? actName(v[k]) : fmtVal(v[k], L[1]);
    if (val != null && !out.some((o) => o.l === L[0])) out.push({ l: L[0], v: val });
  }
  if (c) for (const k of ckeys) {
    const L = HC_LABEL[k]; const val = fmtVal(c[k], L[1]);
    if (val != null) out.push({ l: L[0], v: val });
  }
  for (const e of extra || []) if (e && e.v != null) out.push(e);
  return out;
}

const dhwOnOf = (v) => !!(v.threeWayValve || v.dhwCharging || v.dhwActive || /hot ?water|warmwasser|dhw/i.test(String(v.hpActivity || '')));
const isDefrost = (v) => /defrost|abtau/i.test(String(v.hpActivity || ''));
const auxStage = (v) => {
  if (v.auxStep1 == null && v.auxStep2 == null && v.auxStep3 == null && v.auxHeater == null) return null;
  const n = [v.auxStep1, v.auxStep2, v.auxStep3].filter(Boolean).length;
  return n || (v.auxHeater ? 1 : 0);
};
const genOf = (v) => (v.hpCompressor != null || v.burner != null ? !!(v.hpCompressor || v.burner) : null);

// Räume aus externen Quellen (rooms.json), vom Tracker je Abfrage gesetzt
let ROOMS = [];
const roomTxt = (r) => `${r.name} ${t(r.temp)} unter Soll ${t(r.setpoint)}${r.valve != null ? ` (Ventil ${Math.round(r.valve * 100)} %)` : ''}${r.window ? ', Fenster offen' : ''}`;
const coldRoomList = (circuit) => ROOMS.filter((r) => has(r.temp, r.setpoint) && r.temp < r.setpoint && (!circuit || !r.circuit || r.circuit === circuit))
  .sort((a, b) => (b.lead - a.lead) || ((a.temp - a.setpoint) - (b.temp - b.setpoint)));
// Heizkreise und Räume, die unter dem Soll liegen
function coldRooms(circuits) {
  const r = circuits.filter((c) => has(c.roomTemp, c.roomSet) && c.roomTemp < c.roomSet)
    .map((c) => `${c.name}: Raum ${t(c.roomTemp)} unter Soll ${t(c.roomSet)}`);
  const rr = coldRoomList();
  if (rr.length) r.push(`Räume unter Soll: ${rr.slice(0, 3).map(roomTxt).join(', ')}${rr.length > 3 ? ` und ${rr.length - 3} weitere` : ''}`);
  return r;
}
function dhwNeed(v) {
  if (has(v.dhwTemp, v.dhwSet)) {
    const d = v.dhwSet - v.dhwTemp;
    return d > 0 ? `Speicher ${t(v.dhwTemp)} liegt ${f(d)} K unter dem Warmwasser-Soll ${t(v.dhwSet)}`
      : `Speicher ${t(v.dhwTemp)}, Warmwasser-Soll ${t(v.dhwSet)}`;
  }
  return 'Warmwasseranforderung der Regelung';
}
function heatNeed(v, circuits) {
  const r = [];
  if (has(v.flowTemp, v.flowSet) && v.flowTemp < v.flowSet) r.push(`Vorlauf ${t(v.flowTemp)} unter Vorlauf-Soll ${t(v.flowSet)}`);
  r.push(...coldRooms(circuits));
  if (!r.length && has(v.flowSet)) r.push(`Vorlauf-Soll ${t(v.flowSet)} angefordert`);
  return r;
}

/* ------------------------------------------------ Thermische Desinfektion */
// Läuft gerade eine? true/false, null = EMS-ESP liefert den Wert nicht.
// Nur der Wert des Wärmeerzeugers zählt: thermostat.dhw.disinfecting ist trotz des Namens die Einstellung
// „automatische thermische Desinfektion ein/aus“ (EMS-ESP: Telegramm 0x2F5, schreibbar) und kein Laufstatus.
function disinfectingOf(raw) {
  const x = (raw || {})['boiler.dhw.disinfecting'];
  return x == null || x === '' ? null : x === true || /^(an|on|ein|true|1|ja)$/i.test(String(x).trim());
}
function disinfReason(on, v, raw) {
  const num = (k) => { const x = raw[k]; return x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x); };
  const target = num('boiler.dhw.disinfectiontemp'), low = num('boiler.dhw.curtemp2');
  const temps = `Speicher oben ${t(v.dhwTemp)}${low != null ? `, unten ${t(low)}` : ''}`;
  if (on) return `Thermische Desinfektion gestartet: Speicher wird${target != null ? ` auf ${t(target)}` : ''} aufgeheizt (${temps})`;
  return `Thermische Desinfektion beendet: ${temps}${target != null && has(v.dhwTemp) ? (v.dhwTemp >= target - 1 ? `, Ziel ${t(target)} erreicht` : `, Ziel ${t(target)} am oberen Fühler nicht erreicht`) : ''}`;
}

/* ---------------------------------------------------------- Schaltglieder */
// get(v, circuits) -> Zustand (null = unbekannt); reason(on, v, circuits, prev) -> Text; keys -> Datengrundlage
function actors(v, circuits, raw) {
  const A = [];
  // Fehlercodes je Gerät (Rohwerte *.lastcode)
  for (const [k, val] of Object.entries(raw || {})) {
    if (!/(^|\.)lastcode$/.test(k) || val == null || String(val).trim() === '') continue;
    const device = k.split('.')[0];
    A.push({ id: `fault.${device}`, group: 'fault', name: `Störung ${DEVICE_NAME[device] || device}`, fault: true, device,
      get: () => String(val).trim(), keys: ['hpActivity', 'outdoorTemp', 'flowTemp', 'flowSet', 'returnTemp', 'dhwTemp', 'pressure'],
      reason: (now) => faultReason(parseFault(now), device) });
  }
  A.push(
    { id: 'comp', group: 'gen', name: 'Kompressor', get: () => (v.hpCompressor == null ? null : !!v.hpCompressor),
      keys: ['hpActivity', 'outdoorTemp', 'flowTemp', 'flowSet', 'returnTemp', 'dhwTemp', 'dhwSet', 'brineIn', 'hpCompSpeed'], reason: genReason, hc: true },
    { id: 'burner', group: 'gen', name: 'Brenner', get: () => (v.burner == null ? null : !!v.burner),
      keys: ['outdoorTemp', 'flowTemp', 'flowSet', 'boilerTemp', 'returnTemp', 'dhwTemp', 'dhwSet', 'burnerPower'], reason: genReason, hc: true },
    { id: 'aux', group: 'aux', name: 'Heizstab', get: () => auxStage(v), stage: true,
      keys: ['hpActivity', 'outdoorTemp', 'flowTemp', 'flowSet', 'dhwTemp', 'dhwSet', 'hpCompSpeed'], reason: auxReason },
    { id: 'hpump', group: 'pump', name: 'Heizungspumpe',
      get: () => (v.heatingPump != null ? !!v.heatingPump : v.hpCircSpeed != null ? v.hpCircSpeed > 0 : v.pumpMod != null ? v.pumpMod > 0 : null),
      keys: ['hpActivity', 'outdoorTemp', 'flowTemp', 'flowSet', 'dhwTemp', 'dhwSet', 'hpCircSpeed', 'pumpMod'], reason: hpumpReason },
    { id: 'brine', group: 'pump', name: 'Solepumpe', get: () => (v.brinePumpSpeed == null ? null : v.brinePumpSpeed > 0),
      keys: ['hpActivity', 'brineIn', 'brineOut', 'brinePumpSpeed'], reason: brineReason },
    { id: 'dhwvalve', group: 'valve', name: 'Umschaltventil Warmwasser', valve: true, get: () => (v.threeWayValve == null ? null : !!v.threeWayValve),
      keys: ['hpActivity', 'dhwTemp', 'dhwSet', 'flowTemp', 'outdoorTemp'], reason: dhwValveReason },
    { id: 'disinf', group: 'mode', name: 'Thermische Desinfektion', get: () => disinfectingOf(raw),
      keys: ['hpActivity', 'dhwTemp', 'dhwSet', 'flowTemp'], reason: (on, val) => disinfReason(on, val, raw || {}) },
    { id: 'circ', group: 'pump', name: 'Zirkulationspumpe', get: () => (v.dhwCirc == null ? null : !!v.dhwCirc),
      keys: ['dhwTemp', 'dhwSet'], reason: (on) => on
        ? 'Zirkulation angefordert – über Zeitprogramm oder Zapfimpuls (EMS-ESP meldet nicht, welches von beiden)'
        : 'Zirkulationsanforderung beendet (Zeitprogramm / Laufzeit abgelaufen)' },
    { id: 'solar', group: 'pump', name: 'Solarpumpe', get: () => (v.solarPump == null ? null : !!v.solarPump),
      keys: ['collectorTemp', 'tankBottomTemp', 'dhwTemp', 'solarPumpMod'], reason: solarReason },
    { id: 'activity', group: 'mode', name: 'Betriebsart Wärmepumpe', mode: true, get: () => actName(v.hpActivity),
      keys: ['outdoorTemp', 'flowTemp', 'flowSet', 'dhwTemp', 'dhwSet', 'hpCompSpeed'], reason: activityReason, hc: true },
  );
  for (const c of circuits) {
    A.push({ id: `hc.${c.id}.pump`, group: 'pump', name: `Heizkreispumpe ${c.name}`, circuit: c, get: () => (c.pump == null ? null : !!c.pump),
      keys: ['outdoorTemp', 'hpActivity', 'flowTemp'], ckeys: ['roomTemp', 'roomSet', 'flowTemp', 'flowSet', 'mode'], reason: hcPumpReason });
    A.push({ id: `hc.${c.id}.mixer`, group: 'valve', name: `Mischer ${c.name}`, valve: true, circuit: c,
      get: () => (c.valve == null ? null : c.valve > 0),
      keys: ['flowTemp', 'outdoorTemp'], ckeys: ['flowTemp', 'flowSet', 'valve', 'roomTemp', 'roomSet'], reason: mixerReason });
    A.push({ id: `hc.${c.id}.mode`, group: 'mode', name: `Modus ${c.name}`, mode: true, circuit: c, get: () => (c.mode == null ? null : String(c.mode)),
      keys: ['outdoorTemp'], ckeys: ['roomTemp', 'roomSet'], reason: (on, _v, _c, prev) => `Betriebsart des Heizkreises geändert (${prev} → ${on}) – Zeitprogramm oder manuelle Umschaltung` });
  }
  return A;
}

/* ------------------------------------------------------------ Störungen */
// Bekannte Codes (Buderus/Bosch EMS plus); unbekannte werden mit Hinweis auf das Servicehandbuch protokolliert
const FAULTS = {
  'A11/1000': 'Systemkonfiguration nicht abgeschlossen/bestätigt',
  'A11/1010': 'Keine Kommunikation über den EMS-Bus',
  'A01/5350': 'Störung in der Steuereinheit des Verdichters im Kältekreis',
  'A11/3061': 'Keine Kommunikation mit dem Mischermodul Heizkreis 1', 'A11/3062': 'Keine Kommunikation mit dem Mischermodul Heizkreis 2',
  'A11/3063': 'Keine Kommunikation mit dem Mischermodul Heizkreis 3', 'A11/3064': 'Keine Kommunikation mit dem Mischermodul Heizkreis 4',
};
const FAULT_HINT = {
  'A11/3061': 'Busleitung und Adresse (Kodierschalter) am Mischermodul prüfen; kurzzeitig z. B. nach Spannungseinbruch oder Neustart',
  'A11/1010': 'Busleitung prüfen; tritt auch nach längerem Stromausfall auf',
};
for (const k of ['A11/3062', 'A11/3063', 'A11/3064']) FAULT_HINT[k] = FAULT_HINT['A11/3061'];
FAULT_HINT['A01/5350'] = 'die Wärmepumpe startet selbst neu; bleibt die Störung danach bestehen, Fachbetrieb oder Kundendienst informieren';
const DEVICE_NAME = { thermostat: 'Bedieneinheit', boiler: 'Wärmeerzeuger', mixer: 'Mischermodul', solar: 'Solarmodul', heatpump: 'Wärmepumpe' };

/** „A11(3061) 17.12.2026 05:52-17.12.2026 05:59“ → { code, sub, from, to } */
function parseFault(s) {
  const t = String(s || '').trim();
  const m = /^([A-Z0-9]{1,4})\s*\(\s*(\d+)\s*\)\s*(.*)$/i.exec(t);
  if (!m) return { raw: t, code: t.split(/\s/)[0] || t, sub: null, from: null, to: null };
  const times = m[3].split(/\s*-\s*(?=\d{2}\.\d{2}\.\d{4})/).map((x) => x.trim()).filter(Boolean);
  return { raw: t, code: m[1].toUpperCase(), sub: m[2], from: times[0] || null, to: times[1] || null };
}
const deDate = (s) => { const m = /(\d{2})\.(\d{2})\.(\d{4})\s+(\d{1,2}):(\d{2})/.exec(s || ''); return m ? new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5]).getTime() : null; };
function faultReason(p, device) {
  const key = `${p.code}/${p.sub}`;
  const what = FAULTS[key] || 'Bedeutung siehe Servicehandbuch bzw. Anleitung des Geräts';
  const a = deDate(p.from), b = deDate(p.to);
  let when = '';
  if (p.from && p.to && a && b) {
    const mins = Math.round((b - a) / 60000);
    when = p.from === p.to ? ` · am ${p.from}` : ` · aktiv von ${p.from} bis ${p.to}${mins >= 0 ? ` (${mins} min), inzwischen behoben` : ''}`;
  } else if (p.from) when = ` · seit ${p.from}`;
  const hint = FAULT_HINT[key] ? ` – ${FAULT_HINT[key]}` : '';
  return `${DEVICE_NAME[device] || device} meldet ${p.code}${p.sub ? ` (${p.sub})` : ''}: ${what}${when}${hint}`;
}

/* ------------------------------------------------------------- Ursachen */
function genReason(on, v, circuits, prev, pv) {
  if (on) {
    if (isDefrost(v)) return 'Abtauen: der Verdampfer wird enteist';
    if (dhwOnOf(v)) return `Warmwasserbereitung: ${dhwNeed(v)}`;
    const r = heatNeed(v, circuits);
    return r.length ? `Heizanforderung: ${r.join('; ')}` : 'Heizanforderung der Regelung (aus den Werten nicht näher erkennbar)';
  }
  if (pv && dhwOnOf(pv) && !dhwOnOf(v)) {
    return has(v.dhwTemp, v.dhwSet) && v.dhwTemp >= v.dhwSet - 1
      ? `Warmwasser-Soll erreicht: Speicher ${t(v.dhwTemp)}, Soll ${t(v.dhwSet)}` : `Warmwasserladung beendet (Speicher ${t(v.dhwTemp)}, Soll ${t(v.dhwSet)})`;
  }
  if (pv && isDefrost(pv)) return 'Abtauvorgang beendet';
  const r = [];
  if (has(v.flowTemp, v.flowSet) && v.flowTemp >= v.flowSet) r.push(`Vorlauf ${t(v.flowTemp)} hat das Soll ${t(v.flowSet)} erreicht`);
  const warm = circuits.filter((c) => has(c.roomTemp, c.roomSet) && c.roomTemp >= c.roomSet).map((c) => `${c.name}: Raum ${t(c.roomTemp)} ≥ Soll ${t(c.roomSet)}`);
  if (warm.length && !coldRooms(circuits).length) r.push(...warm);
  return r.length ? `Wärmeanforderung gedeckt: ${r.join('; ')}` : 'Anforderung beendet – aus den Werten nicht eindeutig erkennbar (z. B. Taktsperre, Sperrzeit des Netzbetreibers oder Regelung)';
}
function auxReason(stage, v, circuits, prev) {
  if (stage > 0 && prev > 0) return `Leistungsstufe ${stage > prev ? 'erhöht' : 'verringert'} (Stufe ${prev} → ${stage})${stage > prev ? ': ' + auxWhy(v, circuits).join('; ') : ''}`;
  if (stage > 0) return `Zugeschaltet (Stufe ${stage}). Mögliche Ursache: ${auxWhy(v, circuits).join('; ')}`;
  return 'Abgeschaltet: Anforderung an den Zuheizer beendet'
    + (has(v.flowTemp, v.flowSet) && v.flowTemp >= v.flowSet ? ` (Vorlauf ${t(v.flowTemp)} ≥ Soll ${t(v.flowSet)})` : '');
}
function auxWhy(v, circuits) {
  const r = [];
  if (v.hpCompressor === false) r.push('Kompressor läuft nicht, Wärmeanforderung besteht');
  if (dhwOnOf(v) && has(v.dhwSet) && v.dhwSet >= 58) r.push(`Warmwasser-Soll ${t(v.dhwSet)} – oberhalb dessen, was die Wärmepumpe allein erreicht (z. B. thermische Desinfektion)`);
  else if (dhwOnOf(v)) r.push(`Warmwasserbereitung: ${dhwNeed(v)}`);
  if (has(v.outdoorTemp) && v.outdoorTemp <= -5) r.push(`niedrige Außentemperatur ${t(v.outdoorTemp)} (Bivalenzbetrieb)`);
  if (has(v.flowTemp, v.flowSet) && v.flowSet - v.flowTemp >= 5) r.push(`Vorlauf ${t(v.flowTemp)} liegt ${f(v.flowSet - v.flowTemp)} K unter Soll ${t(v.flowSet)}`);
  if (isDefrost(v)) r.push('Unterstützung während des Abtauens');
  if (!r.length) r.push(...heatNeed(v, circuits));
  return r.length ? r : ['aus den Werten nicht eindeutig erkennbar'];
}
function hpumpReason(on, v, circuits, prev, pv) {
  if (on) {
    if (dhwOnOf(v)) return `Warmwasserbereitung: ${dhwNeed(v)}`;
    if (genOf(v)) return `Wärmeerzeuger läuft – ${heatNeed(v, circuits).join('; ') || 'Heizbetrieb'}`;
    const r = heatNeed(v, circuits);
    if (r.length) return `Heizanforderung: ${r.join('; ')}`;
    if (has(v.outdoorTemp) && v.outdoorTemp < 3) return `Mögliche Ursache: Frostschutz (Außen ${t(v.outdoorTemp)})`;
    return 'Pumpe angefordert – Ursache aus den Werten nicht erkennbar (z. B. Pumpenvorlauf, Blockierschutz)';
  }
  if (pv && genOf(pv) === true && genOf(v) === false) return 'Wärmeerzeuger aus – Heizungspumpe abgeschaltet';
  if (genOf(v) === false) return `Keine Wärmeanforderung mehr (Wärmeerzeuger aus${has(v.flowTemp, v.flowSet) ? `, Vorlauf ${t(v.flowTemp)}, Soll ${t(v.flowSet)}` : ''})`;
  return 'Pumpe abgeschaltet – Ursache aus den Werten nicht erkennbar';
}
function brineReason(on, v) {
  if (on) return v.hpCompressor ? 'Läuft mit dem Kompressor: Wärmequelle (Erdsonde) wird angefordert' : 'Solepumpe angefordert (Vorlauf vor dem Kompressorstart)';
  return v.hpCompressor === false ? 'Kompressor aus – Wärmequelle nicht mehr benötigt' : 'Solepumpe abgeschaltet';
}
function dhwValveReason(on, v) {
  if (on) return `Umgeschaltet auf Warmwasser: ${dhwNeed(v)}`;
  return has(v.dhwTemp, v.dhwSet) && v.dhwTemp >= v.dhwSet - 1
    ? `Zurück auf Heizen: Speicher ${t(v.dhwTemp)} hat das Soll ${t(v.dhwSet)} erreicht`
    : `Zurück auf Heizen: Warmwasserladung beendet (Speicher ${t(v.dhwTemp)}, Soll ${t(v.dhwSet)})`;
}
function solarReason(on, v) {
  const bottom = v.tankBottomTemp ?? v.dhwTemp;
  if (has(v.collectorTemp, bottom)) {
    const d = v.collectorTemp - bottom;
    return on ? `Kollektor ${t(v.collectorTemp)} ist ${f(d)} K wärmer als der Speicher (${t(bottom)}) – Einschaltdifferenz erreicht`
      : `Temperaturdifferenz Kollektor ${t(v.collectorTemp)} zu Speicher ${t(bottom)} nur noch ${f(d)} K (oder Speicher-Maximaltemperatur erreicht)`;
  }
  return on ? 'Solarertrag verfügbar' : 'Kein Solarertrag mehr';
}
function activityReason(now, v, circuits, prev) {
  const from = prev || '–';
  if (/warmwasser/i.test(now)) return `Regelung wechselt ${from} → ${now}: ${dhwNeed(v)}`;
  if (/heizen/i.test(now)) return `Regelung wechselt ${from} → ${now}: ${heatNeed(v, circuits).join('; ') || 'Heizanforderung'}`;
  if (/abtau/i.test(now)) return `Regelung wechselt ${from} → ${now}: Verdampfer vereist (Sole/Luft-Seite)`;
  if (/bereit/i.test(now)) return `Regelung wechselt ${from} → ${now}: keine Anforderung mehr`;
  return `Regelung wechselt ${from} → ${now}`;
}
function hcPumpReason(on, v, circuits, prev, pv, c) {
  if (on) {
    const r = [];
    if (has(c.roomTemp, c.roomSet) && c.roomTemp < c.roomSet) r.push(`Raum ${t(c.roomTemp)} unter Soll ${t(c.roomSet)}`);
    const rr = coldRoomList(c.id);
    if (rr.length) r.push(rr.slice(0, 3).map(roomTxt).join(', '));
    if (has(c.flowSet) && c.flowSet > 0) r.push(`Vorlauf-Soll des Kreises ${t(c.flowSet)}`);
    if (c.mode) r.push(`Modus ${c.mode}`);
    return `Heizanforderung des Heizkreises: ${r.join('; ') || 'aus den Werten nicht näher erkennbar'}`;
  }
  if (dhwOnOf(v)) return 'Warmwasservorrang: Heizkreis wird während der Warmwasserladung abgeschaltet';
  if (has(c.roomTemp, c.roomSet) && c.roomTemp >= c.roomSet) return `Raum-Soll erreicht: Raum ${t(c.roomTemp)} ≥ Soll ${t(c.roomSet)}`;
  if (c.mode && /off|aus|eco|night|nacht|absenk/i.test(c.mode)) return `Heizkreis im Modus ${c.mode} (Absenkung/Aus)`;
  return 'Heizanforderung des Heizkreises beendet – Ursache aus den Werten nicht eindeutig erkennbar';
}
function mixerReason(open, v, circuits, prev, pv, c) {
  if (open) {
    const pre = !(genOf(v) || v.heatingPump) ? ' Hinweis: Wärmeerzeuger/Heizungspumpe aus – es fließt kein heißes Wasser nach.' : '';
    return (has(c.flowTemp, c.flowSet) && c.flowTemp < c.flowSet
      ? `Vorlauf des Kreises ${t(c.flowTemp)} unter Soll ${t(c.flowSet)} – Mischer öffnet (${f(c.valve, 0)} %)`
      : `Mischer öffnet (${f(c.valve, 0)} %)${has(c.flowSet) ? `, Vorlauf-Soll ${t(c.flowSet)}` : ''}`) + pre;
  }
  if (has(c.flowTemp, c.flowSet) && c.flowTemp >= c.flowSet) return `Vorlauf des Kreises ${t(c.flowTemp)} hat das Soll ${t(c.flowSet)} erreicht – Mischer schließt`;
  if (c.pump === false) return 'Heizkreis aus – Mischer schließt';
  return 'Mischer geschlossen – Ursache aus den Werten nicht eindeutig erkennbar';
}

/* -------------------------------------------------------------- Tracker */
const { createArchive } = require('./archive');
function createTracker({ file, max, onAdd, log, fs, path }) {
  const archive = createArchive({ file, keyOf: (e) => `${e.ts}|${e.id}`, log, fs, path });
  let entries = [];
  try { entries = JSON.parse(fs.readFileSync(file, 'utf8')); if (!Array.isArray(entries)) entries = []; } catch (_) { entries = []; }
  const last = new Map();   // id -> letzter Zustand
  let prevV = null;

  function save() {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify(entries));
      fs.renameSync(file + '.tmp', file);
    } catch (e) { log(`Schaltprotokoll konnte nicht gespeichert werden: ${e.code || e.message}`); }
  }

  function track(v, circuits, ts, rooms, raw) {
    ROOMS = Array.isArray(rooms) ? rooms : [];
    let added = 0;
    for (const a of actors(v, circuits, raw)) {
      const now = a.get();
      if (now == null) continue;
      if (!last.has(a.id)) {
        // erster Wert: nur merken – Störungen aber protokollieren, wenn sie noch nicht im Protokoll stehen
        // (z. B. aufgetreten, während die App nicht lief)
        const prevLogged = a.fault ? [...entries].reverse().find((e) => e.id === a.id) : null;
        if (!a.fault || (prevLogged && prevLogged.value === now)) { last.set(a.id, now); continue; }
        last.set(a.id, prevLogged ? prevLogged.value : null);
      }
      const prev = last.get(a.id);
      if (prev === now) continue;
      last.set(a.id, now);
      let action;
      if (a.fault) { const p = parseFault(now); action = `${p.code}${p.sub ? ` (${p.sub})` : ''}`; }
      else if (a.mode) action = `${prev} → ${now}`;
      else if (a.stage) action = now === 0 ? 'Aus' : prev === 0 ? `Ein (Stufe ${now})` : `Stufe ${prev} → ${now}`;
      else if (a.valve) action = now ? 'geöffnet' : 'geschlossen';
      else action = now ? 'Start' : 'Stopp';
      let reason;
      try { reason = a.reason(now, v, circuits, prev, prevV, a.circuit); } catch (e) { reason = 'Ursache konnte nicht ermittelt werden'; }
      const extra = [];
      if (a.hc && circuits.length) for (const c of circuits) {
        if (has(c.roomTemp, c.roomSet)) extra.push({ l: `Raum ${c.name}`, v: `${f(c.roomTemp)} / Soll ${f(c.roomSet)} °C` });
      }
      // Raumdaten: Führungsräume und Räume unter Soll (höchstens vier)
      if ((a.hc || a.circuit) && ROOMS.length) {
        const rs = ROOMS.filter((r) => has(r.temp) && (!a.circuit || !r.circuit || r.circuit === a.circuit.id))
          .filter((r) => r.lead || (has(r.setpoint) && r.temp < r.setpoint)).slice(0, 4);
        for (const r of rs) extra.push({ l: r.name, v: `${f(r.temp)}${has(r.setpoint) ? ` / Soll ${f(r.setpoint)}` : ''} °C${r.valve != null ? ` · Ventil ${Math.round(r.valve * 100)} %` : ''}${r.window ? ' · Fenster offen' : ''}` });
      }
      if (a.id !== 'aux' && auxStage(v)) extra.push({ l: 'Heizstab', v: `Stufe ${auxStage(v)}` });
      if (a.id !== 'comp' && a.id !== 'burner' && genOf(v) != null) extra.push({ l: v.hpCompressor != null ? 'Kompressor' : 'Brenner', v: genOf(v) ? 'an' : 'aus' });
      entries.push({ ts, id: a.id, group: a.group, name: a.name, action, ...(a.fault ? { value: now } : {}), on: a.mode || a.fault ? null : !!now, reason,
        basis: basisOf(v, a.keys, a.circuit, a.ckeys || [], extra) });
      added++;
    }
    prevV = v;
    if (added) {
      if (onAdd) for (const e of entries.slice(-added)) onAdd(e);
      archive.trim(entries, max);
      save();
    }
    return added;
  }
  return {
    track,
    list: (limit) => entries.slice(-limit).reverse(),
    all: () => archive.all(entries),                    // einschließlich Archiv
    total: () => entries.length + archive.count(),
    rev: () => (entries.length ? `${entries.length + archive.count()}:${entries[entries.length - 1].ts}` : '0'),
    clear: () => { entries = []; archive.clear(); save(); },
    csv: () => {
      const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
      return '\ufeff' + ['Zeit;Komponente;Aktion;Ursache (abgeleitet);Datengrundlage',
        ...archive.all(entries).map((e) => [new Date(e.ts).toISOString(), q(e.name), q(e.action), q(e.reason),
          q((e.basis || []).map((b) => `${b.l}: ${b.v}`).join(' | '))].join(';'))].join('\r\n');
    },
  };
}

module.exports = { createTracker, disinfectingOf };
