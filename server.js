'use strict';
/*
 * EMS-ESP Heizungs-Schema – Backend
 * Fragt die REST-API von EMS-ESP ab, normalisiert die Werte über eine
 * Mapping-Datei und verteilt sie per Server-Sent Events an die Browser.
 * Node >= 18 (eingebautes fetch); Abhängigkeiten: „pg“ (Datenbank) und „nodemailer“ (E-Mail).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const env = process.env;
const truthy = (v) => /^(1|true|yes|on|ja)$/i.test(String(v || '').trim());

const cfg = {
  host: (env.EMSESP_HOST || '').trim().replace(/\/+$/, ''),
  token: (env.EMSESP_TOKEN || '').trim(),
  devices: (env.EMSESP_DEVICES || 'boiler,thermostat,mixer,solar')
    .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  interval: Math.max(2, Number(env.POLL_INTERVAL) || 10) * 1000,
  timeout: Math.max(1, Number(env.EMSESP_TIMEOUT) || 8) * 1000,
  port: Number(env.PORT) || 8080,
  title: env.APP_TITLE || 'Heizungsanlage',
  mappingFile: env.MAPPING_FILE || path.join(__dirname, 'config', 'mapping.json'),
};
cfg.demo = truthy(env.DEMO) || !cfg.host;
cfg.demoType = /^(hp|heatpump|wp|waermepumpe|wärmepumpe)$/i.test(env.DEMO_TYPE || '') ? 'heatpump' : 'boiler';
const baseUrl = cfg.host && !/^https?:\/\//i.test(cfg.host) ? 'http://' + cfg.host : cfg.host;
const PUBLIC = path.join(__dirname, 'public');
let APP_VERSION = '?';
try { APP_VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version; } catch (_) {}
const DEFAULT_MAPPING = path.join(__dirname, 'mapping.default.json');

const log = (...a) => console.log(new Date().toISOString(), ...a);
const { createTracker, disinfectingOf } = require('./events');
const { createHistory, dayOf, dayStart, nextDay } = require('./history');
const { createSettings } = require('./settings');
const { createRooms } = require('./rooms');
const { createProfile } = require('./profile');
const { createAnalysis, writePackage, describe, DAILY_VERSION } = require('./analysis');
const { createArchive } = require('./archive');
const { createDb, createRawTracker } = require('./db');
const { createUi } = require('./ui');
const { createHours } = require('./hours');
const { createConfig } = require('./config');
const { createTariff } = require('./tariff');
const { createClock } = require('./uhrzeit');
const { createInsights } = require('./insights');
const { createNotify } = require('./notify');
let notify = null;
let db = null;                                        // wird weiter unten angelegt, sobald alle Quellen bereitstehen

/* ---------------------------------------------------------------- Mapping */
let mapping = { values: {}, circuits: [] };

function loadMapping() {
  try {
    if (!fs.existsSync(cfg.mappingFile)) {
      try {
        fs.mkdirSync(path.dirname(cfg.mappingFile), { recursive: true });
        fs.copyFileSync(DEFAULT_MAPPING, cfg.mappingFile);
        log(`Standard-Mapping nach ${cfg.mappingFile} kopiert – dort anpassbar.`);
      } catch (e) {
        log(`Hinweis: Mapping konnte nicht nach ${cfg.mappingFile} kopiert werden (${e.code || e.message}), nutze Standard.`);
        mapping = JSON.parse(fs.readFileSync(DEFAULT_MAPPING, 'utf8'));
        return;
      }
    }
    mapping = JSON.parse(fs.readFileSync(cfg.mappingFile, 'utf8'));
    // neue Werte aus der Vorlage ergänzen, eigene Zuordnungen haben Vorrang
    const def = JSON.parse(fs.readFileSync(DEFAULT_MAPPING, 'utf8'));
    mapping.values = { ...def.values, ...(mapping.values || {}) };
    for (const k of ['historyRaw', 'settingsInclude', 'settingsExclude']) if (!Array.isArray(mapping[k])) mapping[k] = def[k] || [];
    // ältere mapping.json: neue Einstellungen aus der Vorlage ergänzen (abwählen über settingsExclude) und
    // Ausschlüsse streichen, die sich als echte Einstellungen herausgestellt haben
    mapping.settingsInclude = [...new Set([...mapping.settingsInclude, ...(def.settingsInclude || [])])];
    const noLonger = ['thermostat.dhw.disinfecting', 'thermostat.hc*.tempautotemp', 'thermostat.hc*.hpcooling'];
    mapping.settingsExclude = mapping.settingsExclude.filter((x) => !noLonger.includes(String(x).toLowerCase().replace(/_/g, '.')));
    log(`Mapping geladen: ${cfg.mappingFile}`);
  } catch (e) {
    log(`Mapping fehlerhaft (${e.message}) – nutze Standard-Mapping.`);
    mapping = JSON.parse(fs.readFileSync(DEFAULT_MAPPING, 'utf8'));
  }
}
loadMapping();
fs.watchFile(cfg.mappingFile, { interval: 5000 }, (cur, prev) => {
  if (cur.mtimeMs !== prev.mtimeMs) loadMapping();
});

const BOOL = new Set(['burner', 'heatingActive', 'dhwActive', 'dhwCharging', 'threeWayValve',
  'heatingPump', 'dhwCirc', 'solarPump', 'pump', 'hpCompressor', 'auxHeater', 'auxStep1', 'auxStep2', 'auxStep3']);
const STR = new Set(['mode', 'serviceCode', 'lastCode', 'hpActivity']);
const ON = new Set(['on', 'true', '1', 'an', 'ein', 'ja', 'yes', 'aktiv', 'active', 'offen', 'open']);

const norm = (k) => String(k).toLowerCase().replace(/_/g, '.');

function toBool(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v > 0;
  const s = String(v).trim().toLowerCase();
  if (ON.has(s)) return true;
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) ? n > 0 : false;
}
function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
function conv(name, v) {
  if (v === undefined) return null;
  if (BOOL.has(name)) return toBool(v);
  if (STR.has(name)) return String(v);
  return toNum(v);
}
function pick(raw, keys) {
  for (const k of [].concat(keys || [])) {
    const v = raw[norm(k)];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
}
function flatten(obj, prefix, out) {
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) {
    const key = norm((prefix ? prefix + '.' : '') + k);
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

function resolve(raw) {
  const values = {};
  for (const [name, keys] of Object.entries(mapping.values || {})) {
    if (name.startsWith('_')) continue;
    values[name] = conv(name, pick(raw, keys));
  }
  const circuits = [];
  for (const c of mapping.circuits || []) {
    if (!c || c.enabled === false) continue;
    const v = {};
    let found = false;
    for (const [name, keys] of Object.entries(c.values || {})) {
      const x = conv(name, pick(raw, keys));
      v[name] = x;
      if (x !== null) found = true;
    }
    if (!found && c.hideIfEmpty !== false) continue;
    const mixed = c.mixed === true || (c.mixed !== false && v.valve != null);
    circuits.push({ id: c.id, name: c.name || c.id, type: c.type || 'radiator', mixed, ...v });
  }
  return { values, circuits };
}

/* ------------------------------------------------------------ EMS-ESP-API */
async function fetchDevice(dev) {
  const headers = { Accept: 'application/json' };
  if (cfg.token) headers.Authorization = 'Bearer ' + cfg.token;
  const res = await fetch(`${baseUrl}/api/${encodeURIComponent(dev)}`, {
    headers, signal: AbortSignal.timeout(cfg.timeout),
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}${text ? ' – ' + text.slice(0, 120) : ''}`);
    err.status = res.status;
    throw err;
  }
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('keine gültige JSON-Antwort'); }
  if (data && typeof data === 'object' && typeof data.message === 'string' && Object.keys(data).length <= 2) {
    const err = new Error(data.message);
    err.status = 400;
    throw err;
  }
  return data;
}

const missing = new Map(); // Gerät -> Zyklus, ab dem erneut versucht wird
let cycle = 0;

async function pollLive() {
  cycle++;
  const raw = {};
  const devices = [];
  const errors = [];
  // nacheinander, um den ESP32 nicht mit parallelen Anfragen zu belasten
  for (const dev of cfg.devices) {
    const retryAt = missing.get(dev);
    if (retryAt && cycle < retryAt) continue;
    try {
      flatten(await fetchDevice(dev), dev, raw);
      devices.push(dev);
      if (missing.has(dev)) { missing.delete(dev); log(`Gerät "${dev}" antwortet wieder.`); }
    } catch (e) {
      if (e.status === 400 || e.status === 404) {
        if (!missing.has(dev)) log(`Gerät "${dev}" nicht vorhanden (${e.message}) – wird nur gelegentlich erneut abgefragt.`);
        missing.set(dev, cycle + 30);
      } else {
        const why = e.name === 'TimeoutError' ? 'Zeitüberschreitung' : e.cause?.code || e.message;
        errors.push(`${dev}: ${why}`);
      }
    }
  }
  return { raw, devices, errors };
}

/* ------------------------------------------------------------- Demo-Modus */
const sim = { flow: 42, ret: 36, boil: 44, dhw: 50, bottom: 38, r1: 20.6, r2: 21.2, r3: 20.4, mix: 30,
  coll: 25, starts: 18342, work: 287654, up: 1250000, wasBurner: false, last: Date.now(), startsW: 6120, workW: 41200 };

function demoRaw() {
  const now = Date.now();
  const dt = Math.min(10, (now - sim.last) / 1000);
  sim.last = now;
  const t = now / 1000;
  const ph = t % 180;                       // 3-Minuten-Zyklus für die Vorführung
  const dhw = ph < 35;                      // Speicherladung
  const heat = ph >= 45 && ph < 140;        // Heizbetrieb mit Brenner
  const burner = dhw || heat;
  const power = dhw ? 100 : heat ? Math.round(48 + 22 * Math.sin(t / 9)) : 0;
  const k = 1 - Math.exp(-dt / 8);
  const flowSet = dhw ? 72 : heat ? 54 : 35;
  sim.flow += (flowSet - sim.flow) * k;
  sim.ret += (sim.flow - (dhw ? 14 : 9) - sim.ret) * k;
  sim.boil += (sim.flow + 1.5 - sim.boil) * k;
  sim.dhw = dhw ? Math.min(60, sim.dhw + 0.3 * dt) : Math.max(45, sim.dhw - 0.02 * dt);
  sim.mix += (Math.min(sim.flow, 34) - sim.mix) * k;
  sim.r1 += ((heat ? 21.4 : 20.7) - sim.r1) * k * 0.05;
  sim.r2 += ((heat ? 22.1 : 21.6) - sim.r2) * k * 0.05;
  sim.r3 += ((heat ? 20.8 : 20.1) - sim.r3) * k * 0.05;
  const d = new Date();
  const sun = Math.max(0, Math.sin(((d.getHours() + d.getMinutes() / 60) - 7) / 11 * Math.PI));
  sim.coll += (8 + 62 * sun - sim.coll) * k * 0.3;
  const solarPump = sim.coll > sim.bottom + 6;
  sim.bottom = Math.min(58, Math.max(30, sim.bottom + (solarPump ? 0.03 : -0.004) * dt));
  if (burner && !sim.wasBurner) { sim.starts++; if (dhw) sim.startsW++; }
  if (burner && dhw) sim.workW += dt / 60;
  sim.wasBurner = burner;
  if (burner) sim.work += dt / 60;
  sim.up += dt / 60;
  const outdoor = 3 + 4 * Math.sin(t / 1800);
  const onoff = (b) => (b ? 'on' : 'off');
  const r1 = (x) => Math.round(x * 10) / 10;
  const pump = !(ph >= 140 && ph < 150) ? true : false;
  const circ = (t % 600) < 200;

  const data = {
    boiler: {
      curflowtemp: r1(sim.flow), selflowtemp: flowSet, rettemp: r1(sim.ret), boiltemp: r1(sim.boil),
      exhausttemp: r1(burner ? sim.flow + 16 : sim.flow + 3), outdoortemp: r1(outdoor),
      syspress: r1(1.6 + 0.05 * Math.sin(t / 60)), burngas: onoff(burner), flamecurr: burner ? r1(15 + power / 12) : 0,
      curburnpow: power, selburnpow: power, heatingactive: onoff(heat), tapwateractive: onoff(dhw),
      heatingpump: onoff(pump), heatingpumpmod: pump ? (burner ? 70 : 35) : 0,
      burnstarts: sim.starts, burnworkmin: Math.round(sim.work), ubauptime: Math.round(sim.up),
      servicecode: dhw ? '=H' : heat ? '-H' : '0Y', lastcode: '6A(227) 12.11.2026 08:13 (2 min)',
      dhw: { seltemp: 55, curtemp: r1(sim.dhw), charging: onoff(dhw), '3wayvalve': onoff(dhw), circpump: onoff(circ), starts: sim.startsW, workm: Math.round(sim.workW) },
      heatingtemp: 75, burnmaxpower: 100, burnminpower: 20, boilhyston: -6, boilhystoff: 6, burnminperiod: 10, pumpdelay: 2,
    },
    thermostat: {
      dampedoutdoortemp: r1(outdoor + 0.6), building: 'medium', minexttemp: -12,
      hc1: { seltemp: 21, currtemp: r1(sim.r1), mode: 'auto', targetflowtemp: 54, designtemp: Math.floor(t / 600) % 2 ? 70 : 72, offsettemp: 0,
        minflowtemp: 25, maxflowtemp: 80, controlmode: 'outdoor', comforttemp: 21, ecotemp: 17, summertemp: 18 },
      hc2: { seltemp: 22, currtemp: r1(sim.r2), mode: 'auto', targetflowtemp: 34 },
    },
    mixer: { hc2: { flowtemphc: r1(sim.mix), pumpstatus: onoff(pump && !dhw), valvestatus: heat ? Math.round(40 + 25 * Math.sin(t / 13)) : 12, flowsettemp: 34 } },
    solar: { collectortemp: r1(sim.coll), cylbottomtemp: r1(sim.bottom), solarpump: onoff(solarPump), solarpumpmod: solarPump ? 60 : 0 },
  };
  const raw = {};
  for (const [dev, obj] of Object.entries(data)) flatten(obj, dev, raw);
  return { raw, devices: Object.keys(data), errors: [] };
}

/* Demo: Sole/Wasser-Wärmepumpe (Erdsonden) */
const hps = { tc1: 32, tc0: 28, tc3: 34, bin: 9.5, bout: 6.5, dhw: 47, r1: 20.8, r2: 21.4, mix: 28,
  nrg: 18450, cons: 4210, aux: 312, last: Date.now(),
  nrgH: 15120, nrgW: 3330, consH: 3320, consW: 890, auxH: 260, auxW: 52, starts: 8127, startsW: 1434, rtH: 469180, rtW: 91062, wasComp: false };
function demoRawHP() {
  const now = Date.now();
  const dt = Math.min(10, (now - hps.last) / 1000);
  hps.last = now;
  const t = now / 1000;
  const ph = t % 240;                       // 4-Minuten-Zyklus
  const dhw = ph < 50;                      // Warmwasserladung
  const heat = ph >= 60 && ph < 200;        // Heizbetrieb
  const dis = dhw && Math.floor(t / 240) % 5 === 0;   // Demo: jede fünfte Ladung ist eine thermische Desinfektion
  const comp = dhw || heat;
  const spd = dhw ? 88 : heat ? Math.round(55 + 12 * Math.sin(t / 11)) : 0;
  const k = 1 - Math.exp(-dt / 10);
  const set = dhw ? 55 : heat ? 34 : 26;
  hps.tc1 += (set - hps.tc1) * k;
  hps.tc0 += (hps.tc1 - (comp ? (dhw ? 6 : 4.5) : 0.5) - hps.tc0) * k;
  hps.tc3 += (hps.tc1 + (comp ? 3 : 0) - hps.tc3) * k;
  hps.bin += ((comp ? 8.2 : 10.5) - hps.bin) * k * 0.4;
  hps.bout += ((comp ? hps.bin - 3.2 : hps.bin - 0.3) - hps.bout) * k;
  hps.dhw = dis ? Math.min(65.5, hps.dhw + 0.5 * dt) : dhw ? Math.max(hps.dhw, Math.min(52, hps.dhw + 0.12 * dt)) : Math.max(44, hps.dhw - (hps.dhw > 52 ? 0.1 : 0.01) * dt);
  hps.mix += (Math.min(hps.tc1, 30) - hps.mix) * k;
  hps.r1 += ((heat ? 21.3 : 20.8) - hps.r1) * k * 0.05;
  hps.r2 += ((heat ? 22 : 21.5) - hps.r2) * k * 0.05;
  const kw = comp ? spd / 100 * 7.5 : 0;
  hps.nrg += kw * dt / 3600;
  hps.cons += kw / 4.4 * dt / 3600;
  if (dhw) { hps.nrgW += kw * dt / 3600; hps.consW += kw / 3.2 * dt / 3600; hps.rtW += dt / 60; }
  else if (heat) { hps.nrgH += kw * dt / 3600; hps.consH += kw / 5.1 * dt / 3600; hps.rtH += dt / 60; }
  if (comp && !hps.wasComp) { hps.starts++; if (dhw) hps.startsW++; }
  hps.wasComp = comp;
  const onoff = (b) => (b ? 'on' : 'off');
  const r1 = (x) => Math.round(x * 10) / 10;
  const circOn = !(ph >= 200 && ph < 215);
  const outdoor = 2 + 3 * Math.sin(t / 1800);
  // Heizstab: in jedem zweiten Zyklus zugeschaltet (Stufe 2 bei Warmwasser, sonst Stufe 1)
  const aux = Math.floor(t / 240) % 2 === 0 && comp ? (dhw ? 2 : 1) : 0;
  hps.aux += aux * 3 * dt / 3600;
  if (dhw) hps.auxW += aux * 3 * dt / 3600; else hps.auxH += aux * 3 * dt / 3600;
  const set10 = Math.floor(t / 600) % 2;   // Demo: alle 10 Minuten wechselt eine Einstellung
  const data = {
    boiler: {
      hpcompon: onoff(comp), hpactivity: dhw ? 'hot water' : heat ? 'heating' : 'none', hpcompspd: spd,
      hppower: r1(kw), hpcurrpower: comp ? Math.round(kw * 1000 / (dhw ? 3.2 : 5.1)) : 0, hphotgas: r1(comp ? hps.tc3 + (dhw ? 22 : 14) : hps.tc3), hptc1: r1(hps.tc1), hptc0: r1(hps.tc0), hptc3: r1(hps.tc3),
      // Kältekreis-Fühler (TR5 Verdichter ein, TR6 aus, TR7 Verflüssiger ein, TR3 aus, TR4 Verdampfer ein, TR1 Verdichter, PL1/PH1)
      hptr5: r1(comp ? hps.bout - 4 : hps.bout), hptr6: r1(comp ? hps.tc3 + (dhw ? 22 : 14) : hps.tc3), hptr7: r1(comp ? hps.tc3 + (dhw ? 19 : 12) : hps.tc3),
      hptr3: r1(comp ? hps.tc0 + 2 : hps.tc0), hptr4: r1(comp ? hps.bout - 7 : hps.bout), hptr1: r1(comp ? 48 + spd / 5 : 24),
      hppl1: r1(comp ? hps.bout - 6 : hps.bout), hpph1: r1(comp ? hps.tc3 + 2 : hps.tc3), expvalve: comp ? 28 : 0,
      hpbrinein: r1(hps.bin), hpbrineout: r1(hps.bout), hpbrinepumpspd: comp ? (dhw ? 85 : 70) : 0,
      hpcircspd: circOn ? (dhw ? 90 : comp ? 60 : 35) : 0, hpswitchvalve: onoff(dhw),
      selflowtemp: set, outdoortemp: r1(outdoor), syspress: 1.8, heatingpump: onoff(circOn),
      heatingactive: onoff(heat), tapwateractive: onoff(false),
      nrgtotal: Math.round(hps.nrg), nrgconstotal: Math.round(hps.cons),
      auxheaterstatus: onoff(aux > 0), elheatstep1: onoff(aux >= 1), elheatstep2: onoff(aux >= 2), elheatstep3: onoff(false),
      auxelecheatnrgconstotal: r1(hps.aux), auxelecheatnrgconsheating: r1(hps.auxH),
      nrgsupptotal: r1(hps.nrg), nrgsuppheating: r1(hps.nrgH), nrgconscomptotal: r1(hps.cons), nrgconscompheating: r1(hps.consH),
      totalcompstarts: hps.starts, uptimecompheating: Math.round(hps.rtH), pc0lpm: circOn ? (dhw ? 24 : 18.5) : 0,
      hptargetspd: comp ? Math.min(100, spd + 4) : 0, auxheaterlevel: aux ? aux * 50 : 0,
      tempparmode: -7, auxheaterdelay: 300, auxheateroff: 'off', auxmaxlimit: 2, maxheatcomp: '6 kW', maxheatheat: '9 kW',
      silentmode: 'off', silentfrom: 1320, silentto: 420, hpmaxpower: 100, tempdiffheat: 5,
      dhw: { seltemp: 50, curtemp: r1(hps.dhw), charging: onoff(dhw), circpump: onoff((t % 600) < 150),
        nrgsupp: r1(hps.nrgW), nrgconscomp: r1(hps.consW), auxelecheatnrgcons: r1(hps.auxW), startshp: hps.startsW, uptimecomp: Math.round(hps.rtW),
        comfoff: 62, ecooff: 63, ecoplusoff: 55, disinfectiontemp: 65, disinfecting: onoff(dis), settemp: 55, tempecoplus: 42, curtemp2: r1(hps.dhw - (dhw ? 4 : 9)) },
    },
    thermostat: {
      dampedoutdoortemp: r1(outdoor + 0.4), building: 'medium', damping: 'on', minexttemp: -12, datetime: new Date().toLocaleString('de-DE'),
      hc1: { seltemp: 21, currtemp: r1(hps.r1), mode: 'auto', targetflowtemp: 34, designtemp: set10 ? 40 : 42, offsettemp: 0,
        minflowtemp: 0, maxflowtemp: 45, baseflowtemp: 25, controlmode: 'weather compensated', roominfluence: 0, comforttemp: 21, ecotemp: 19, summertemp: 16,
        summermode: 'winter', heatoffdelay: 3, heatondelay: 3, nofrosttemp: 5 },
      dhw: { mode: 'Eco+', disinfecting: 'on', disinfectday: 'tu', disinfecttime: 120 },
      hc2: { seltemp: 21.5, currtemp: r1(hps.r2), mode: 'auto', targetflowtemp: 29 },
    },
    mixer: { hc2: { flowtemphc: r1(hps.mix), pumpstatus: onoff(circOn && !dhw), valvestatus: heat ? Math.round(55 + 20 * Math.sin(t / 15)) : 20, flowsettemp: 29 } },
  };
  const raw = {};
  for (const [dev, obj] of Object.entries(data)) flatten(obj, dev, raw);
  return { raw, devices: Object.keys(data), errors: [] };
}

/* Muster mit * (beliebige Zeichen) auf normalisierte Schlüssel anwenden */
const globCache = new Map();
function globRe(list) {
  const key = JSON.stringify(list || []);
  if (!globCache.has(key)) {
    const parts = (list || []).map((g) => norm(g).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'));
    globCache.set(key, parts.length ? new RegExp(`^(?:${parts.join('|')})$`) : /^$^/);
  }
  return globCache.get(key);
}

/* ----------------------------------------------------------- Status/Poll */
let state = { ok: false, ts: null, error: null, values: {}, circuits: [], raw: {}, devices: [] };
let lastErr = '';

/* ------------------------------------------------ Warmwasser-Protokoll */
const logDir = env.LOG_DIR || path.join(path.dirname(cfg.mappingFile), 'logs');
const dhwLogFile = path.join(logDir, 'dhw.json');
const DHW_LOG_MAX = Number(env.DHW_LOG_MAX) || 3000;
let dhwLog = [];
try { dhwLog = JSON.parse(fs.readFileSync(dhwLogFile, 'utf8')); if (!Array.isArray(dhwLog)) dhwLog = []; } catch (_) { dhwLog = []; }
const dhwArchive = createArchive({ file: dhwLogFile, keyOf: (e) => String(e.start), log, fs, path });
const dhwAll = () => dhwArchive.all(dhwLog);
let dhwCur = null, dhwLastTs = null, dhwPrevGen = false;
const round = (x, d = 1) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);

const HISTORY_ENABLED = env.HISTORY_ENABLED == null || env.HISTORY_ENABLED === '' ? true : truthy(env.HISTORY_ENABLED);
const HISTORY_DAYS = Math.max(0, Number(env.HISTORY_DAYS) || 0);   // 0 = unbegrenzt
const historyDir = env.HISTORY_DIR || path.join(path.dirname(cfg.mappingFile), 'history');
const history = createHistory({ dir: historyDir, days: HISTORY_DAYS, enabled: HISTORY_ENABLED, onLine: (l) => db && db.minute(l), log, fs, path });

/** eine Abfrage als flaches Objekt für den Verlauf */
function historySample(values, circuits, raw, rooms) {
  const s = {};
  for (const [k, x] of Object.entries(values)) s[k] = x;
  s.dhwOn = dhwActiveOf(values);
  if (values.hpCompressor != null || values.burner != null) s.genOn = !!(values.hpCompressor || values.burner);
  if ([values.auxStep1, values.auxStep2, values.auxStep3, values.auxHeater].some((x) => x != null)) {
    s.auxStage = [values.auxStep1, values.auxStep2, values.auxStep3].filter(Boolean).length || (values.auxHeater ? 1 : 0);
  }
  for (const c of circuits) for (const [k, x] of Object.entries(c)) {
    if (['id', 'name', 'type', 'mixed'].includes(k)) continue;
    s[`hc.${c.id}.${k}`] = x;
  }
  const re = globRe(mapping.historyRaw);
  for (const [k, x] of Object.entries(raw)) {
    if (!re.test(k)) continue;
    const n = toNum(x);
    s['raw.' + k] = n != null ? n : typeof x === 'string' && ON.has(x.trim().toLowerCase()) ? true
      : typeof x === 'string' && /^(off|aus|false|nein|no|inaktiv)$/i.test(x.trim()) ? false : String(x);
  }
  for (const [id, r] of Object.entries(rooms || {})) for (const [k, x] of Object.entries(r)) s[`room.${id}.${k}`] = x;
  return s;
}

const roomsFile = env.ROOMS_FILE || path.join(path.dirname(cfg.mappingFile), 'rooms.json');
const rooms = createRooms({ file: roomsFile, env, log, fs, path, demo: cfg.demo });
const INGEST_TOKEN = (env.INGEST_TOKEN || '').trim();

/* Demo: Raumwerte wie von openHAB (laufen als push:-Werte ein) */
const demoRoom = { wz: 21.2, ku: 20.6, sz: 19.4 };
function demoRooms(ts) {
  const t = ts / 1000, heat = state.values.heatingActive || state.values.hpCompressor || state.values.burner;
  const o = {};
  for (const [id, soll] of [['wz', 21.5], ['ku', 21], ['sz', 19]]) {
    const win = id === 'ku' ? (t % 900) < 90 : id === 'sz' ? (t % 1800) < 120 : false;
    demoRoom[id] += ((heat ? soll + 0.4 : soll - 0.6) - demoRoom[id]) * 0.004 - (win ? 0.02 : 0);
    const diff = soll - demoRoom[id];
    Object.assign(o, { [`${id}_temp`]: Math.round(demoRoom[id] * 10) / 10, [`${id}_soll`]: soll,
      [`${id}_ventil`]: `${Math.round(Math.max(0, Math.min(100, 30 + diff * 60)))} %`, [`${id}_fenster`]: win ? 'OPEN' : 'CLOSED',
      [`${id}_feuchte`]: `${Math.round(45 + 5 * Math.sin(t / 3000))} %` });
  }
  rooms.ingest(o, ts);
}

const profile = createProfile({ file: env.PROFILE_FILE || path.join(path.dirname(cfg.mappingFile), 'anlage.json'),
  notesFile: path.join(logDir, 'notes.json'), log, fs, path });

const ui = createUi({ file: path.join(path.dirname(cfg.mappingFile), 'ui.json'), log, fs, path });
const analysis = createAnalysis({ history, fs, path, log });

/* EMS-ESP-Version und Geräte (ohne Adressen), höchstens stündlich abgefragt */
let emsInfoCache = null;
async function emsInfo() {
  if (cfg.demo) return { version: 'Demo', devices: (state.devices || []).map((t) => ({ type: t })) };
  if (emsInfoCache && Date.now() - emsInfoCache.ts < 3600000) return emsInfoCache.data;
  const data = { version: null, devices: [] };
  try {
    const headers = { Accept: 'application/json' };
    if (cfg.token) headers.Authorization = 'Bearer ' + cfg.token;
    const res = await fetch(`${baseUrl}/api/system`, { headers, signal: AbortSignal.timeout(cfg.timeout) });
    if (res.ok) {
      const j = await res.json();
      const find = (o, depth = 0) => {
        if (!o || typeof o !== 'object' || depth > 3) return;
        for (const [k, v] of Object.entries(o)) {
          if (!data.version && /^version$/i.test(k) && typeof v === 'string') data.version = v;
          if (/^devices$/i.test(k) && Array.isArray(v)) {
            for (const d of v) if (d && typeof d === 'object') data.devices.push({ type: String(d.type || d.devicetype || ''), name: String(d.name || ''), brand: d.brand ? String(d.brand) : undefined });
          } else if (v && typeof v === 'object') find(v, depth + 1);
        }
      };
      find(j);
    }
  } catch (_) {}
  if (!data.devices.length) data.devices = (state.devices || []).map((t) => ({ type: t }));
  emsInfoCache = { ts: Date.now(), data };
  return data;
}

const settingLabel = (e) => settings.label(e);
const settings = createSettings({ file: path.join(logDir, 'settings.json'), max: Number(env.SETTINGS_LOG_MAX) || 5000, onAdd: (e) => db && db.row('settings', { ...e, label: settingLabel(e) }), log, fs, path });

const events = createTracker({ file: path.join(logDir, 'events.json'), max: Number(env.EVENT_LOG_MAX) || 5000, onAdd: (e) => { if (db) db.row('events', e); if (notify) notify.event(e); }, log, fs, path });

/* ------------------------- Auswertungen, Strompreise, Benachrichtigungen */
const configDir = path.dirname(cfg.mappingFile);
const hours = createHours({ history, fs, path, log });
const config = createConfig({ file: path.join(configDir, 'einstellungen.json'), env, fs, path, log });
const tariff = createTariff({ dir: path.join(configDir, 'preise'), config, hours, analysis, history, env, fs, path, log });
const insights = createInsights({ hours, settings, rooms: () => rooms.rooms(), config, settingLabel });
notify = createNotify({ config, title: cfg.title, file: path.join(logDir, 'meldungen.json'), onAdd: (e) => db && db.row('notices', e), log, fs, path });
/** teure Auswertungen kurz zwischenspeichern, gleichzeitige Aufrufe teilen sich eine Berechnung */
const memo = {};
function cached(key, ms, f) {
  const m = memo[key];
  if (m && (m.busy || Date.now() - m.ts < ms)) return m.p;
  const e = memo[key] = { ts: Date.now(), busy: true };
  e.p = f().finally(() => { e.busy = false; e.ts = Date.now(); });
  e.p.catch(() => { if (memo[key] === e) delete memo[key]; });
  return e.p;
}
const forget = () => { for (const k of Object.keys(memo)) delete memo[k]; };
const HC_FIELD = { flowTemp: 'Vorlauf nach Mischer', flowSet: 'Vorlauf-Soll Heizkreis', valve: 'Mischerstellung', pump: 'Heizkreispumpe', roomTemp: 'Raumtemperatur Regler', roomSet: 'Raum-Soll Regler' };
const RAW_LABEL = [[/targetflowtemp$/, 'Vorlauf-Soll laut Heizkurve'], [/dhw\.curtemp2$/, 'Warmwasser-Speicher unten'], [/\.currtemp$/, 'Raumtemperatur Regler'], [/\.seltemp$/, 'Raum-Soll Regler'], [/syspress$/, 'Anlagendruck'], [/selflowtemp$/, 'Vorlauf-Soll Erzeuger'], [/dhw\.curflow$/, 'Warmwasser-Zapfmenge']];
const RUN_LABEL = { brineIn: 'Sole ein (nur im Betrieb)', brineOut: 'Sole aus (nur im Betrieb)', flowTemp: 'Vorlauf (nur im Heizbetrieb)', returnTemp: 'Rücklauf (nur im Heizbetrieb)', flowSet: 'Vorlauf-Soll (nur im Heizbetrieb)' };
function chartKeys() {
  const { num, sw } = hours.keys(), byId = Object.fromEntries(rooms.exportRooms().map((r) => [r.id, r]));
  return num.map((k) => {
    const d = describe(k, mapping, byId), m = /^(hc|room)\.([^.]+)\.(.+)$/.exec(k), on = sw.has(k);
    const grp = k.startsWith('raw.') ? 'Weitere Rohwerte' : k.startsWith('lauf.') ? 'Nur im Betrieb' : m ? (m[1] === 'hc' ? 'Heizkreise' : 'Räume') : 'Anlage';
    let label = k.startsWith('raw.') ? k.slice(4) : k.startsWith('lauf.') ? RUN_LABEL[k.slice(5)] || k : d.bedeutung.replace(/^Raum /, '').replace(/ \((Ist|Fühler|Grundlage|abgeleitet|Umschalt|Modulation|vom|zum).*\)$/, '');
    let unit = d.einheit; if (k.startsWith('lauf.')) unit = '°C';
    if (k.startsWith('raw.')) {
      const n = RAW_LABEL.find(([re]) => re.test(k)); if (n) label = n[1];
      const hc = /\.(hc\d+)\./.exec(k); if (n && hc) label += ' ' + hc[1].toUpperCase();
      unit = /temp\d?$|\.(hptl2|hpta4|hptw1|flowtemphc)$/.test(k) ? '°C' : /pow$|mod$|rate$|recvalve$|auxheatmix$/.test(k) ? '%' : /curflow$/.test(k) ? 'l/min' : /syspress$/.test(k) ? 'bar' : '';
    }
    if (m && m[1] === 'hc') { const c = (mapping.circuits || []).find((x) => x.id === m[2]); label = `${(c && c.name) || m[2]}: ${HC_FIELD[m[3]] || m[3]}`; }
    // Anteile 0–1 als Prozent
    const pct = on || /^Anteil/.test(unit);
    return { key: k, label, unit: pct ? '%' : unit || '', f: pct ? 100 : 1, group: grp, sw: on };
  }).sort((a, b) => a.group.localeCompare(b.group, 'de') || a.label.localeCompare(b.label, 'de'));
}

/* ----------------------------------------------------------- Datenbank */
const readLayout = () => { try { return JSON.parse(fs.readFileSync(layoutFile, 'utf8')); } catch (_) { return null; } };
db = createDb({ env: cfg.demo ? {} : env, history, spillFile: path.join(logDir, 'rohwerte-offen.ndjson'), log, fs, path, sources: {
  events: () => events.all(), dhw: () => dhwAll(),
  settings: () => settings.all().map((e) => ({ ...e, label: settingLabel(e) })),
  notes: () => profile.notes(), ui: () => ui.get(), prices: (t) => tariff.prices(t), notices: () => notify.all(),
  daily: (day) => analysis.daily(day, day)[0] || null, dailyVersion: DAILY_VERSION,
  // Adressen und Token von openHAB und Home Assistant bleiben draußen
  configs: () => ({ steckbrief: profile.getProfile(), raeume: rooms.rooms(), layout: readLayout(), mapping,
    einstellungen_ausgangsstand: settings.baseline(), einstellungen_aktuell: settings.current(), app: config.plain() }),
} });
if (cfg.demo && (env.DB_HOST || env.DATABASE_URL)) log('Datenbank: im Demo-Modus abgeschaltet, damit keine Demo-Werte hineingelangen.');
const rawChanges = createRawTracker();
/** Rohwerte, die über Mapping oder historyRaw schon im Verlauf stehen */
function coveredKeys(raw) {
  const out = new Set(), re = globRe(mapping.historyRaw);
  const add = (keys) => { for (const k of [].concat(keys || [])) { const x = raw[norm(k)]; if (x != null && x !== '') { out.add(norm(k)); return; } } };
  for (const [name, keys] of Object.entries(mapping.values || {})) if (!name.startsWith('_')) add(keys);
  for (const c of mapping.circuits || []) if (c && c.enabled !== false) for (const keys of Object.values(c.values || {})) add(keys);
  for (const k of Object.keys(raw)) if (re.test(k)) out.add(k);
  return out;
}

function saveDhwLog() {
  try {
    fs.mkdirSync(logDir, { recursive: true });
    const tmp = dhwLogFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(dhwLog));
    fs.renameSync(tmp, dhwLogFile);
  } catch (e) { log(`Warmwasser-Protokoll konnte nicht gespeichert werden: ${e.code || e.message}`); }
}
function dhwActiveOf(v) {
  return !!(v.threeWayValve || v.dhwCharging || v.dhwActive || /hot ?water|warmwasser|dhw/i.test(String(v.hpActivity || '')));
}
// Erfasst jede Warmwasserladung als Eintrag (Start, Ende, Temperaturen, Energie, Heizstab …)
function trackDhw(v, ts, raw) {
  const dt = dhwLastTs ? Math.min(300, (ts - dhwLastTs) / 1000) : 0;
  dhwLastTs = ts;
  const on = dhwActiveOf(v);
  const gen = !!(v.hpCompressor || v.burner);
  const aux = !!(v.auxHeater || v.auxStep1 || v.auxStep2 || v.auxStep3);
  if (on && !dhwCur) {
    dhwCur = { start: ts, tStart: v.dhwTemp, tMax: v.dhwTemp, set: v.dhwSet, outdoor: v.outdoorTemp,
      gen: v.hpCompressor != null ? 'hp' : 'gb', heat: 0, elec: 0, hasHeat: false, hasElec: false,
      e0: v.energyTotal, c0: v.energyConsTotal, auxSec: 0, starts: gen ? 1 : 0, maxFlow: v.flowTemp, dhwSamples: 0, disinfect: !!disinfectingOf(raw) };
  } else if (on && dhwCur) {
    if (disinfectingOf(raw)) dhwCur.disinfect = true;
    if (v.hpPower != null) { dhwCur.heat += v.hpPower * dt / 3600; dhwCur.hasHeat = true; }
    if (v.hpElecPower != null) { dhwCur.elec += v.hpElecPower * dt / 3600000; dhwCur.hasElec = true; }
    if (aux) dhwCur.auxSec += dt;
    if (gen && !dhwPrevGen) dhwCur.starts++;
    if (v.flowTemp != null) dhwCur.maxFlow = Math.max(dhwCur.maxFlow ?? -1e9, v.flowTemp);
    if (v.dhwTemp != null) dhwCur.tMax = Math.max(dhwCur.tMax ?? -1e9, v.dhwTemp);
    if (v.dhwSet != null) dhwCur.set = v.dhwSet;
  } else if (!on && dhwCur) {
    const c = dhwCur; dhwCur = null;
    const dur = (ts - c.start) / 1000;
    if (dur >= 30) {
      const dE = c.e0 != null && v.energyTotal != null ? v.energyTotal - c.e0 : null;
      const dC = c.c0 != null && v.energyConsTotal != null ? v.energyConsTotal - c.c0 : null;
      const heat = c.hasHeat ? c.heat : dE;
      const elec = c.hasElec ? c.elec : dC;
      dhwLog.push({
        start: c.start, end: ts, dur: Math.round(dur), gen: c.gen,
        tStart: round(c.tStart), tEnd: round(v.dhwTemp ?? c.tMax), tMax: round(c.tMax), set: round(c.set),
        outdoor: round(c.outdoor), maxFlow: round(c.maxFlow), heat: round(heat, 2), elec: round(elec, 2),
        cop: heat > 0 && elec > 0 ? round(heat / elec, 2) : null, auxMin: round(c.auxSec / 60), starts: c.starts,
        ...(c.disinfect ? { disinfect: true } : {}),
      });
      if (db) db.row('dhw', dhwLog[dhwLog.length - 1]);
      dhwArchive.trim(dhwLog, DHW_LOG_MAX);
      saveDhwLog();
      log(`Warmwasserladung beendet: ${Math.round(dur / 60)} min, ${round(c.tStart)} → ${round(v.dhwTemp)} °C`);
    }
  }
  dhwPrevGen = gen;
}
function dhwCurrentPublic() {
  if (!dhwCur) return null;
  return { start: dhwCur.start, tStart: round(dhwCur.tStart), tMax: round(dhwCur.tMax), set: round(dhwCur.set),
    heat: dhwCur.hasHeat ? round(dhwCur.heat, 2) : null, elec: dhwCur.hasElec ? round(dhwCur.elec, 2) : null,
    auxMin: round(dhwCur.auxSec / 60), starts: dhwCur.starts, disinfect: !!dhwCur.disinfect };
}
const CSV_COLS = [['start', 'Start'], ['end', 'Ende'], ['dur', 'Dauer_s'], ['tStart', 'Temp_vorher_C'], ['tEnd', 'Temp_nachher_C'],
  ['set', 'Soll_C'], ['maxFlow', 'Vorlauf_max_C'], ['heat', 'Waerme_kWh'], ['elec', 'Strom_kWh'], ['cop', 'Arbeitszahl'],
  ['auxMin', 'Heizstab_min'], ['starts', 'Starts'], ['outdoor', 'Aussen_C']];
function dhwCsv() {
  const iso = (t) => new Date(t).toISOString();
  const num = (x) => (x == null ? '' : String(x).replace('.', ','));
  return '\ufeff' + [CSV_COLS.map((c) => c[1]).join(';'),
    ...dhwAll().map((e) => CSV_COLS.map(([k]) => (k === 'start' || k === 'end' ? iso(e[k]) : num(e[k]))).join(';'))].join('\r\n');
}

function publicState() {
  return {
    ...state,
    dhwCurrent: dhwCurrentPublic(),
    eventsRev: events.rev(),
    settingsRev: settings.uiRev(),
    noticeRev: notify.rev(),
    dhwLogRev: dhwLog.length ? `${dhwLog.length + dhwArchive.count()}:${dhwLog[dhwLog.length - 1].end}` : '0',
    title: cfg.title,
    version: APP_VERSION,
    mode: cfg.demo ? 'demo' : 'live',
    interval: cfg.demo ? 2000 : cfg.interval,
    source: cfg.demo ? null : baseUrl,
  };
}

function checkRules(raw, roomList) {
  try {
    notify.check({ ok: state.ok, error: state.error, raw, values: state.values, rooms: roomList, disinfecting: disinfectingOf(raw), db: db.enabled ? db.connected() : null,
      roomsError: cfg.demo ? null : rooms.problems().join(', ') || null });
  } catch (e) { log('Meldungen: ' + e.message); }
}

async function tick() {
  let r;
  try {
    r = cfg.demo ? (cfg.demoType === 'heatpump' ? demoRawHP() : demoRaw()) : await pollLive();
  } catch (e) {
    r = { raw: {}, devices: [], errors: [e.message] };
  }
  const err = r.errors.join('; ') || null;
  if (Object.keys(r.raw).length) {
    const { values, circuits } = resolve(r.raw);
    state = { ok: true, ts: Date.now(), error: err, values, circuits, raw: r.raw, devices: r.devices };
    try { trackDhw(values, state.ts, r.raw); } catch (e) { log('Warmwasser-Protokoll: ' + e.message); }
    let roomSnap = null, roomList = [];
    try {
      if (cfg.demo && rooms.isDemo()) demoRooms(state.ts);
      rooms.poll();                                   // asynchron, wartet nicht
      roomSnap = rooms.snapshot(r.raw, state.ts);
      roomList = rooms.list(r.raw, state.ts);
    } catch (e) { log('Raumdaten: ' + e.message); }
    try { events.track(values, circuits, state.ts, roomList, r.raw); } catch (e) { log('Schaltprotokoll: ' + e.message); }
    try { 
      settings.track(r.raw, globRe(mapping.settingsInclude), globRe(mapping.settingsExclude), state.ts);
      settings.trackRooms(roomList, state.ts);
    } catch (e) { log('Einstellungs-Protokoll: ' + e.message); }
    try { history.record(historySample(values, circuits, r.raw, roomSnap), state.ts); } catch (e) { log('Verlauf: ' + e.message); }
    checkRules(r.raw, roomList);
    try { if (db.enabled) db.raw(rawChanges(r.raw, coveredKeys(r.raw), state.ts)); } catch (e) { log('Rohwerte: ' + e.message); }
  } else {
    state = { ...state, ok: false, error: err || 'Keine Daten von EMS-ESP erhalten' };
    checkRules({}, []);
  }
  if ((state.error || '') !== lastErr) {
    lastErr = state.error || '';
    log(lastErr ? `Fehler: ${lastErr}` : 'Verbindung zu EMS-ESP ok.');
  }
  broadcast();
  setTimeout(tick, cfg.demo ? 2000 : cfg.interval);
}

/* -------------------------------------------------------------- Webserver */
const clients = new Set();
function broadcast() {
  const msg = `data: ${JSON.stringify(publicState())}\n\n`;
  for (const res of clients) res.write(msg);
}
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 25000);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

/* ------------------------------------------------- Layout (Bearbeitung) */
const layoutFile = env.LAYOUT_FILE || path.join(path.dirname(cfg.mappingFile), 'layout.json');
const editPassword = (env.EDIT_PASSWORD || '').trim();
const clock = createClock({
  baseUrl, token: cfg.token, timeout: cfg.timeout, demo: cfg.demo, getState: () => state, log,
  readThermostat: async () => { const r = {}; flatten(await fetchDevice('thermostat'), 'thermostat', r); return r['thermostat.datetime']; },
});

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('Layout zu groß'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleLayout(req, res) {
  try {
    if (req.method === 'GET') {
      let layout = null;
      try { layout = JSON.parse(fs.readFileSync(layoutFile, 'utf8')); } catch (e) {
        if (e.code !== 'ENOENT') log(`layout.json fehlerhaft: ${e.message}`);
      }
      return sendJson(res, 200, { layout, protected: !!editPassword });
    }
    if (req.method === 'PUT' || req.method === 'DELETE') {
      if (editPassword && req.headers['x-edit-token'] !== editPassword) {
        return sendJson(res, 401, { error: 'Passwort für den Bearbeitungsmodus erforderlich' });
      }
      if (req.method === 'DELETE') {
        try { fs.unlinkSync(layoutFile); } catch (e) { if (e.code !== 'ENOENT') throw e; }
        log('Layout zurückgesetzt (Standard-Layout aktiv).');
        return sendJson(res, 200, { ok: true });
      }
      const data = JSON.parse(await readBody(req, 2 * 1024 * 1024));
      if (!data || !Array.isArray(data.elements) || !Array.isArray(data.pipes)) {
        return sendJson(res, 400, { error: 'Ungültiges Layout' });
      }
      fs.mkdirSync(path.dirname(layoutFile), { recursive: true });
      const tmp = layoutFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
      fs.renameSync(tmp, layoutFile);
      log(`Layout gespeichert (${data.elements.length} Elemente, ${data.pipes.length} Leitungen).`);
      return sendJson(res, 200, { ok: true });
    }
    res.writeHead(405); res.end();
  } catch (e) {
    const code = e.status || (e instanceof SyntaxError ? 400 : 500);
    sendJson(res, code, { error: e.code === 'EACCES' ? `Keine Schreibrechte auf ${path.dirname(layoutFile)} – Container neu starten oder auf dem Host „chown -R 1000:1000 ./config“` : e.message });
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;

  if (p === '/healthz') return sendJson(res, 200, { ok: true, ems: state.ok });
  if (p === '/api/layout') return handleLayout(req, res);
  if (p === '/api/logs/events.csv') {
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="schaltprotokoll.csv"' });
    return res.end(events.csv());
  }
  if (p === '/api/logs/events') {
    if (req.method === 'DELETE') {
      if (editPassword && req.headers['x-edit-token'] !== editPassword) return sendJson(res, 401, { error: 'Passwort erforderlich' });
      events.clear(); log('Schaltprotokoll geleert.');
      return sendJson(res, 200, { ok: true });
    }
    const limit = Math.max(1, Math.min(5000, Number(url.searchParams.get('limit')) || 1000));
    return sendJson(res, 200, { entries: events.list(limit), total: events.total() });
  }
  if (p === '/api/logs/settings') {
    const limit = Math.max(1, Math.min(5000, Number(url.searchParams.get('limit')) || 1000));
    const lab = (e) => ({ ...e, label: settingLabel(e) });
    return sendJson(res, 200, { entries: settings.changes(limit).map(lab), pending: settings.pending(), total: settings.total(),
      baseline: settings.baseline() ? { ts: settings.baseline().ts, count: Object.keys(settings.baseline().values).length } : null,
      current: Object.entries(settings.current()).map(([key, value]) => ({ key, value, label: settingLabel(key) })) });
  }
  if (p === '/api/logs/dhw.csv') {
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="warmwasser-protokoll.csv"' });
    return res.end(dhwCsv());
  }
  if (p === '/api/logs/dhw') {
    if (req.method === 'DELETE') {
      if (editPassword && req.headers['x-edit-token'] !== editPassword) return sendJson(res, 401, { error: 'Passwort erforderlich' });
      dhwLog = []; dhwArchive.clear(); saveDhwLog(); log('Warmwasser-Protokoll geleert.');
      return sendJson(res, 200, { ok: true });
    }
    const limit = Math.max(1, Math.min(5000, Number(url.searchParams.get('limit')) || 500));
    return sendJson(res, 200, { entries: dhwLog.slice(-limit).reverse(), total: dhwLog.length + dhwArchive.count(), current: dhwCurrentPublic() });
  }
  if (p === '/api/history') {
    if (!history.enabled) return sendJson(res, 404, { error: 'Verlauf ist abgeschaltet (HISTORY_ENABLED=false)' });
    const range = parseRange(url, 7);
    if (range.error) return sendJson(res, 400, { error: range.error });
    let step = [60, 300, 900].includes(Number(url.searchParams.get('step'))) ? Number(url.searchParams.get('step')) : 300;
    if ((range.to - range.from) / 86400000 > 60) step = Math.max(step, 900);
    const keys = (url.searchParams.get('keys') || '').split(',').map((x) => x.trim()).filter(Boolean);
    const rows = history.query(range.from, range.to, step, keys);
    const ks = new Set();
    for (const r of rows) for (const k of Object.keys(r.v)) ks.add(k);
    const cols = [...ks].sort();
    return sendJson(res, 200, {
      from: range.from, to: range.to, step, keys: cols, t: rows.map((r) => r.t),
      v: Object.fromEntries(cols.map((k) => [k, rows.map((r) => r.v[k] ?? null)])),
      min: Object.fromEntries(cols.filter((k) => rows.some((r) => r.lo && r.lo[k] != null)).map((k) => [k, rows.map((r) => (r.lo && r.lo[k]) ?? null)])),
      max: Object.fromEntries(cols.filter((k) => rows.some((r) => r.hi && r.hi[k] != null)).map((k) => [k, rows.map((r) => (r.hi && r.hi[k]) ?? null)])),
    });
  }
  if (p === '/api/ingest') return handleIngest(req, res);
  const answer = (pr) => pr.then((d) => sendJson(res, 200, d)).catch((e) => { log(`${p}: ${e.message}`); sendJson(res, e.status || 500, { error: e.message }); });
  if (['/api/chart', '/api/chart/keys', '/api/heizkurve', '/api/vergleich', '/api/energie'].includes(p)) {
    if (!history.enabled) return sendJson(res, 404, { error: 'Verlauf ist abgeschaltet (HISTORY_ENABLED=false)' });
    if (p === '/api/chart/keys') return answer(Promise.resolve().then(() => ({ keys: chartKeys(), firstDay: history.listDays()[0] || null })));
    if (p === '/api/chart') {
      const from = Number(url.searchParams.get('from')), to = Number(url.searchParams.get('to')), keys = (url.searchParams.get('keys') || '').split(',').filter(Boolean).slice(0, 16);
      if (!(from > 0 && to > from) || to - from > 3700 * 86400000 || !keys.length) return sendJson(res, 400, { error: 'Zeitraum oder Werte fehlen' });
      return answer(hours.chart(from, to, keys));
    }
    if (p === '/api/heizkurve') return answer(cached('curve', 60000, () => insights.curve()));
    if (p === '/api/vergleich') return answer(cached('cmp' + settings.rev(), 300000, async () => ({ eintraege: await insights.compare() })));
    return answer(cached('energy', 60000, () => tariff.energy()));
  }
  if (p === '/api/einstellungen') {
    if (req.method === 'PUT') return handleJsonPut(req, res, (d) => { const c = config.save(d); forget(); tariff.refresh(); return { ok: true, einstellungen: c }; });
    return sendJson(res, 200, { einstellungen: config.public(), tibber: tariff.status() });
  }
  if (p === '/api/tibber/test' && req.method === 'POST') return handleJsonPut(req, res, async (d) => {
    const t = d && typeof d.token === 'string' && d.token && !/^•+$/.test(d.token) ? d.token.trim() : config.token();
    if (!t) throw Object.assign(new Error('Kein Token eingetragen'), { status: 400 });
    try { return { ok: true, homes: await tariff.loadHomes(t) }; } catch (e) { throw Object.assign(new Error(e.cause && e.cause.code ? `Tibber nicht erreichbar (${e.cause.code})` : e.message), { status: 502 }); }
  });
  if (p === '/api/uhrzeit') {
    if (req.method === 'GET') return sendJson(res, 200, clock.status());
    if (req.method === 'POST') return handleJsonPut(req, res, (d) => clock.set(d && d.art));
    res.writeHead(405); return res.end();
  }
  if (p === '/api/meldungen/test' && req.method === 'POST') return handleJsonPut(req, res, async () => ({ ok: true, kanaele: await notify.test() }));
  if (p === '/api/meldungen') return sendJson(res, 200, { entries: notify.list(1000), total: notify.total() });
  if (p === '/api/ui') {
    if (req.method === 'GET') return sendJson(res, 200, { ui: ui.get() });
    if (req.method !== 'PUT') { res.writeHead(405); return res.end(); }
    readBody(req, 32 * 1024).then((b) => { const r = ui.set(JSON.parse(b)); db.touch(); sendJson(res, 200, { ok: true, ui: r }); })
      .catch((e) => sendJson(res, e.status || (e instanceof SyntaxError ? 400 : 500), { error: e.message }));
    return;
  }
  if (p === '/api/db') { db.status().then((s) => sendJson(res, 200, s)); return; }
  if (p === '/api/analysis/summary') {
    if (!history.enabled) return sendJson(res, 404, { error: 'Verlauf ist abgeschaltet (HISTORY_ENABLED=false)' });
    const range = parseRange(url, 30);
    if (range.error) return sendJson(res, 400, { error: range.error });
    try {
      const days = analysis.daily(range.fromDay, range.toDay);
      const avail = new Set(history.listDays());
      let n = 0, nd = 0;
      for (let d = range.fromDay; d <= range.toDay; d = nextDay(d)) nd++;
      for (const d of days) n += d.vollstaendig_ems_pct ?? 0;
      const roomCov = {};
      const sensor = new Set(rooms.rooms().filter((r) => r.temp).map((r) => r.id));
      for (const r of rooms.list({}, Date.now()).filter((x) => sensor.has(x.id))) {
        const vals = days.map((d) => d[`vollstaendig_raum_${r.id}_pct`]).filter((x) => x != null);
        roomCov[r.id] = { name: r.name, pct: nd ? Math.round(vals.reduce((a, b) => a + b, 0) / nd * 10) / 10 : null };
      }
      return sendJson(res, 200, { from: range.fromDay, to: range.toDay, days, firstDay: history.listDays()[0] || null,
        coverage: { ems: nd ? Math.round(n / nd * 10) / 10 : null, daysWithData: days.length, daysTotal: nd, rooms: roomCov },
        hasHistory: avail.size > 0 });
    } catch (e) { log('Analyse: ' + e.message); return sendJson(res, 500, { error: e.message }); }
  }
  if (p === '/api/analysis/package') {
    if (!history.enabled) return sendJson(res, 404, { error: 'Verlauf ist abgeschaltet (HISTORY_ENABLED=false)' });
    const range = parseRange(url, 30);
    if (range.error) return sendJson(res, 400, { error: range.error });
    let step = [60, 300, 900].includes(Number(url.searchParams.get('step'))) ? Number(url.searchParams.get('step')) : 300;
    if ((range.to - range.from) / 86400000 > 60.5) step = Math.max(step, 900);
    res.writeHead(200, { 'Content-Type': 'application/zip', 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="heizung-analyse_${range.fromDay}_${range.toDay}.zip"` });
    const ctx = { history, analysis, settings, profile, rooms, events, mapping, state, version: APP_VERSION, demo: cfg.demo,
      emsInfo, settingLabel, dhwLog: dhwAll, tariff, config, notices: () => notify.all() };
    writePackage(res, ctx, range, step).then(() => res.end()).catch((e) => { log('Analyse-Paket: ' + e.message); res.destroy(e); });
    return;
  }
  if (p === '/api/anlage') {
    if (req.method === 'PUT') return handleJsonPut(req, res, (d) => ({ ok: true, anlage: profile.saveProfile(d) }));
    return sendJson(res, 200, { anlage: profile.getProfile(), protected: !!editPassword });
  }
  if (p === '/api/notes' || p.startsWith('/api/notes/')) {
    const id = p.slice('/api/notes/'.length);
    if (req.method === 'GET') return sendJson(res, 200, { notes: profile.notes() });
    if (req.method === 'POST' && p === '/api/notes') return handleJsonPut(req, res, (d) => ({ ok: true, note: profile.addNote(d) }));
    if (req.method === 'PUT' && id) return handleJsonPut(req, res, (d) => ({ ok: true, note: profile.updateNote(id, d) }));
    if (req.method === 'DELETE' && id) {
      if (editPassword && req.headers['x-edit-token'] !== editPassword) return sendJson(res, 401, { error: 'Passwort erforderlich' });
      try { profile.deleteNote(id); db.touch(); return sendJson(res, 200, { ok: true }); } catch (e) { return sendJson(res, e.status || 500, { error: e.message }); }
    }
    res.writeHead(405); return res.end();
  }
  if (p === '/api/rooms/items') {
    if (editPassword && req.headers['x-edit-token'] !== editPassword) return sendJson(res, 401, { error: 'Passwort für den Bearbeitungsmodus erforderlich' });
    return answer(cached('items', 60000, async () => ({ items: await rooms.items() })));
  }
  if (p === '/api/rooms') {
    if (req.method === 'PUT') return handleJsonPut(req, res, (data) => { rooms.saveConfig(data); forget(); log('Raumkonfiguration gespeichert.'); });
    return sendJson(res, 200, { config: rooms.publicConfig(), rooms: rooms.list(state.raw, Date.now()), details: rooms.details(state.raw, Date.now()), status: rooms.status(), ingest: !!INGEST_TOKEN, now: Date.now() });
  }
  if (p === '/api/state') return sendJson(res, 200, publicState());
  if (p === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
    });
    res.write('retry: 5000\n\n');
    res.write(`data: ${JSON.stringify(publicState())}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }

  const rel = p === '/' ? 'index.html' : decodeURIComponent(p).replace(/^\/+/, '');
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Nicht gefunden'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});

server.listen(cfg.port, () => {
  log(`EMS-ESP Heizungs-Schema ${APP_VERSION} läuft auf Port ${cfg.port}`);
  log(cfg.demo ? `DEMO-Modus aktiv (${cfg.demoType === 'heatpump' ? 'Erdwärmepumpe' : 'Gaskessel'})`
    : `Quelle: ${baseUrl} – Geräte: ${cfg.devices.join(', ')} – Intervall ${cfg.interval / 1000}s`);
  settings.importRooms(history.enabled ? history.listDays() : [], history.readDay, Object.fromEntries(rooms.rooms().filter((r) => r.setpoint).map((r) => [r.id, r.name || r.id])));
  db.start();
  tariff.start();
  if (history.enabled) setTimeout(() => hours.backfill().catch((e) => log('Stundenwerte: ' + e.message)), 15000);
  tick();
});

/** PUT mit JSON-Körper, geschützt mit EDIT_PASSWORD */
async function handleJsonPut(req, res, apply) {
  try {
    if (editPassword && req.headers['x-edit-token'] !== editPassword) return sendJson(res, 401, { error: 'Passwort für den Bearbeitungsmodus erforderlich' });
    const data = JSON.parse(await readBody(req, 512 * 1024));
    const r = await apply(data);
    db.touch();
    sendJson(res, 200, r || { ok: true });
  } catch (e) {
    sendJson(res, e.status || (e instanceof SyntaxError ? 400 : 500), { error: e.code === 'EACCES' ? 'Keine Schreibrechte auf den Konfigurationsordner' : e.message });
  }
}
/** POST /api/ingest – Werte für push:<Name>, nur mit INGEST_TOKEN */
async function handleIngest(req, res) {
  if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
  if (!INGEST_TOKEN) return sendJson(res, 403, { error: 'Gesperrt: INGEST_TOKEN ist nicht gesetzt' });
  const auth = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.headers['x-ingest-token'];
  if (auth !== INGEST_TOKEN) return sendJson(res, 401, { error: 'Token falsch' });
  try {
    const data = JSON.parse(await readBody(req, 64 * 1024));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return sendJson(res, 400, { error: 'JSON-Objekt { "name": wert } erwartet' });
    return sendJson(res, 200, { ok: true, accepted: rooms.ingest(data, Date.now()) });
  } catch (e) { return sendJson(res, e.status || 400, { error: e.message }); }
}

/** Zeitraum aus ?from=JJJJ-MM-TT&to=JJJJ-MM-TT (to inklusive), höchstens 366 Tage */
function parseRange(url, defDays) {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  const today = dayOf(Date.now());
  let to = url.searchParams.get('to') || today, from = url.searchParams.get('from');
  if (!re.test(to) || (from && !re.test(from))) return { error: 'Datum bitte als JJJJ-MM-TT angeben' };
  if (!from) { from = to; for (let i = 1; i < defDays; i++) from = dayOf(dayStart(from) - 43200000); }
  if (from > to) return { error: '„from“ liegt nach „to“' };
  const a = dayStart(from), b = dayStart(nextDay(to));
  if ((b - a) / 86400000 > 366.5) return { error: 'Zeitraum höchstens 366 Tage' };
  return { from: a, to: b, fromDay: from, toDay: to };
}

let stopping = false;
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => {
  if (stopping) return;
  stopping = true;
  try { history.flush(); } catch (_) {}
  server.close();
  await db.stop();
  process.exit(0);
});
