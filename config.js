'use strict';
/*
 * Einstellungen der App aus der Oberfläche (config/einstellungen.json): Zieltemperatur, Strompreis, Meldungen.
 * Geheimnisse (Tibber-Token, Zugangsdaten der Meldekanäle) verlassen den Server nur maskiert.
 */
const MASK = '••••••';
const SECRETS = ['strom.tibberToken', 'meldungen.kanaele.ntfy.token', 'meldungen.kanaele.telegram.token', 'meldungen.kanaele.mail.passwort', 'meldungen.kanaele.webhook.url'];
const DEFAULTS = {
  ziel: { min: 22, max: 22.5 },
  strom: { quelle: 'fest', festpreis_ct: null, abrechnung: 'monat', tibberToken: '', tibberHome: '', monatspreise: {} },
  meldungen: {
    kanaele: { ntfy: { an: false, url: '', token: '' }, telegram: { an: false, token: '', chat: '' }, webhook: { an: false, url: '' },
      mail: { an: false, server: '', port: 587, benutzer: '', passwort: '', von: '', an_adresse: '' } },
    regeln: { stoerung: { an: true }, heizstab: { an: true, minuten: 30 }, raum_kalt: { an: true, kelvin: 2.5, stunden: 4 },
      desinfektion: { an: true, temp: 60 }, daten: { an: true, minuten: 15 } },
  },
};
const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const set = (o, p, v) => { const ks = p.split('.'), l = ks.pop(); let a = o; for (const k of ks) a = a[k]; a[l] = v; };
const clone = (o) => JSON.parse(JSON.stringify(o));

/** übernimmt aus src nur, was es in def gibt, mit passendem Typ */
function shape(def, src, pathName = '') {
  if (pathName === 'strom.monatspreise') {
    const o = {};
    for (const [k, v] of Object.entries(src && typeof src === 'object' ? src : {})) if (/^\d{4}-\d{2}$/.test(k) && Number(v) > 0 && Number(v) < 500) o[k] = Number(v);
    return o;
  }
  if (def && typeof def === 'object') {
    const o = {};
    for (const k of Object.keys(def)) o[k] = shape(def[k], src && typeof src === 'object' ? src[k] : undefined, pathName ? `${pathName}.${k}` : k);
    return o;
  }
  if (src === undefined) return def;
  if (typeof def === 'boolean') return src === true;
  if (typeof def === 'number' || def === null) { const n = src === '' || src === null ? NaN : Number(src); return Number.isFinite(n) && n >= -50 && n <= 100000 ? n : def; }
  return String(src).trim().slice(0, 500);
}

function createConfig({ file, env, fs, path, log }) {
  let data = clone(DEFAULTS);
  try { data = shape(DEFAULTS, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { if (e.code !== 'ENOENT') log(`einstellungen.json fehlerhaft: ${e.message}`); }
  const envToken = (env.TIBBER_TOKEN || '').trim();
  function check(d) {
    const bad = (m) => { throw Object.assign(new Error(m), { status: 400 }); };
    if (!['fest', 'tibber'].includes(d.strom.quelle)) bad('Unbekannte Preisquelle');
    if (!['monat', 'stunde', 'viertelstunde'].includes(d.strom.abrechnung)) bad('Unbekannte Abrechnungsart');
    if (!(d.ziel.min >= 10 && d.ziel.max <= 30 && d.ziel.min <= d.ziel.max)) bad('Zieltemperatur: bitte „von“ kleiner als „bis“ und zwischen 10 und 30 °C');
    for (const [n, u] of [['ntfy', d.meldungen.kanaele.ntfy.url], ['Webhook', d.meldungen.kanaele.webhook.url]]) if (u && !/^https?:\/\//i.test(u)) bad(`${n}: Adresse muss mit http:// oder https:// beginnen`);
  }
  return {
    get: () => data,
    token: () => envToken || data.strom.tibberToken,
    /** für die Oberfläche: Geheimnisse maskiert */
    public() {
      const o = clone(data);
      for (const p of SECRETS) if (get(o, p)) set(o, p, MASK);
      if (envToken) o.strom.tibberToken = MASK;
      return { ...o, umgebung: { tibberToken: !!envToken } };
    },
    /** für Datenbank: ohne Kanäle und Geheimnisse */
    plain: () => { const o = clone(data); delete o.strom.tibberToken; delete o.strom.tibberHome; delete o.meldungen.kanaele; return o; },
    save(patch) {
      const src = { ...data, ...(patch && typeof patch === 'object' ? patch : {}) };
      const next = shape(DEFAULTS, src);
      for (const p of SECRETS) if (get(next, p) === MASK) set(next, p, get(data, p));
      check(next);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2), { mode: 0o600 });
      fs.renameSync(file + '.tmp', file);
      data = next;
      log('Einstellungen gespeichert.');
      return this.public();
    },
  };
}
module.exports = { createConfig };
