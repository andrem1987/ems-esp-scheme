'use strict';
/*
 * Einstellungen der App als flache Liste für das Einstellungs-Protokoll: { schlüssel: { v, label } }
 * Zugangsdaten und Adressen stehen nur als „eingetragen“ darin, Koordinaten gerundet auf 2 Stellen –
 * das Protokoll landet auch in Datenbank und Analyse-Paket.
 */
const NONE = '–';
const yes = (x) => (x ? 'ja' : 'nein');
const set = (x) => (x ? 'eingetragen' : NONE);
const val = (x) => (x == null || x === '' ? NONE : typeof x === 'boolean' ? yes(x) : typeof x === 'number' ? x : String(x).slice(0, 120));

const PROFILE = { 'geraet.typ': 'Gerätetyp', 'geraet.modell': 'Modell', 'geraet.nennleistung_kw': 'Nennleistung kW', waermequelle: 'Wärmequelle', 'puffer.vorhanden': 'Pufferspeicher', 'puffer.liter': 'Puffer Liter',
  speicher_liter: 'Warmwasserspeicher Liter', wohnflaeche_m2: 'Wohnfläche m²', baujahr: 'Baujahr', daemmstand: 'Dämmstand', heizlast_kw: 'Heizlast kW', 'standort.plz': 'Postleitzahl', 'strom.tarif': 'Stromtarif', 'strom.sperrzeiten': 'Sperrzeiten' };
const RULES = { stoerung: 'Störung', heizstab: 'Heizstab läuft lange', raum_kalt: 'Raum zu kalt', desinfektion: 'Desinfektion fehlgeschlagen', daten: 'Keine Daten' };
const UNITS = { an: 'aktiv', minuten: 'Minuten', kelvin: 'Kelvin', stunden: 'Stunden', temp: 'Temperatur' };
const CHANNELS = { ntfy: 'ntfy', telegram: 'Telegram', webhook: 'Webhook', mail: 'E-Mail' };
const ROOM = { name: 'Name', floor: 'Etage', area: 'Fläche m²', circuit: 'Heizkreis', lead: 'Führungsraum', thermostat: 'Ventil über', heizlast_w: 'Heizlast W', norm_innen_c: 'Norm-Innentemperatur', kreise: 'Heizkreise am Verteiler',
  temp: 'Quelle Temperatur', setpoint: 'Quelle Soll', valve: 'Quelle Ventil', window: 'Quelle Fenster', humidity: 'Quelle Feuchte' };
const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);

function appState({ config, profile, rooms }) {
  const out = {}, put = (k, label, v) => { out['app.' + k] = { v, label }; };
  const c = config, s = c.strom, m = c.meldungen;
  put('ziel.min', 'Zieltemperatur von', val(c.ziel.min)); put('ziel.max', 'Zieltemperatur bis', val(c.ziel.max));
  put('strom.quelle', 'Strompreis · Quelle', s.quelle === 'tibber' ? 'Tibber' : 'fester Preis');
  put('strom.festpreis', 'Strompreis · fester Preis ct/kWh', val(s.festpreis_ct)); put('strom.abrechnung', 'Strompreis · Tibber-Abrechnung', val(s.abrechnung)); put('strom.token', 'Strompreis · Tibber-Token', set(s.tibberToken));
  for (const [mo, p] of Object.entries(s.monatspreise || {})) put(`strom.rechnung.${mo}`, `Strompreis · laut Rechnung ${mo}, ct/kWh`, val(p));
  for (const [r, o] of Object.entries(m.regeln)) for (const [f, x] of Object.entries(o)) put(`meldung.${r}.${f}`, `Meldung ${RULES[r] || r} · ${UNITS[f] || f}`, val(x));
  for (const [k, o] of Object.entries(m.kanaele)) put(`kanal.${k}`, `Meldungen über ${CHANNELS[k] || k}`, yes(o.an));
  for (const [k, l] of Object.entries(PROFILE)) { const x = get(profile, k); put(`steckbrief.${k}`, `Steckbrief · ${l}`, k === 'puffer.vorhanden' ? yes(x) : val(x)); }
  for (const h of profile.heizkreise || []) put(`steckbrief.heizkreis.${h.id}`, `Steckbrief · ${h.name || h.id}`, [h.verteilung || 'ohne Angabe', h.gemischt ? 'gemischt' : 'ungemischt', h.einzelraumregelung ? 'Einzelraumregelung' : ''].filter(Boolean).join(', '));
  const st = profile.standort || {}, co = (x) => (x == null ? NONE : Math.round(x * 100) / 100);
  put('steckbrief.standort.lat', 'Steckbrief · Breitengrad', co(st.lat)); put('steckbrief.standort.lon', 'Steckbrief · Längengrad', co(st.lon));
  put('steckbrief.freitext', 'Steckbrief · Freier Text', profile.freitext ? `${profile.freitext.length} Zeichen` : NONE);
  if (!rooms.demo) {
    for (const [k, n] of [['openhab', 'openHAB'], ['homeassistant', 'Home Assistant']]) {
      const x = (rooms.sources || {})[k] || {};
      put(`verbindung.${k}.url`, `${n} · Adresse`, set(x.url)); put(`verbindung.${k}.token`, `${n} · Token`, set(x.token));
    }
    for (const r of rooms.rooms) for (const [f, l] of Object.entries(ROOM)) put(`raum.${r.id}.${f}`, `${r.name || r.id} · ${l}`, f === 'lead' ? yes(r[f]) : val(r[f]));
  }
  return out;
}
module.exports = { appState, NONE };
