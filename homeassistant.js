'use strict';
/*
 * Home Assistant als Quelle für Raumdaten (REST, Langzeit-Zugangstoken).
 * Schreibweise: ha:<entity_id> oder ha:<entity_id>.<attribut>
 * Bei climate-Entitäten genügt die Entität, das passende Attribut ergibt sich aus dem Feld.
 */
const DOMAINS = 'sensor|binary_sensor|climate|number|input_number|input_boolean|switch|valve|cover|select|input_select|weather|water_heater';
const IS_HA = new RegExp(`^(${DOMAINS})\\.[a-z0-9_]+(\\.[A-Za-z0-9_]+)?$`);
const CLIMATE = { temp: ['current_temperature'], setpoint: ['temperature', 'target_temp_low'], humidity: ['current_humidity'], valve: ['valve_position', 'position', 'pi_heating_demand'] };
const PCT = /^(valve_position|position|current_position|pi_heating_demand)$/;

const split = (item) => { const p = String(item).split('.'); return { id: p.slice(0, 2).join('.'), attr: p.slice(2).join('.') || null, domain: p[0] }; };

/** Rohwert eines Felds: { state, pct } – pct: Zahl ist sicher eine Prozentangabe */
function pick(ent, item, field) {
  const { attr, domain } = split(item), a = ent.attributes || {};
  if (attr) return { state: a[attr], pct: PCT.test(attr) };
  if (domain === 'climate' || domain === 'water_heater') {
    for (const k of CLIMATE[field] || []) if (a[k] != null) return { state: a[k], pct: PCT.test(k) };
    if (field === 'valve' && a.hvac_action) return { state: /heating/.test(a.hvac_action) ? 'on' : 'off' };
    return { state: undefined };
  }
  if ((domain === 'valve' || domain === 'cover') && field === 'valve' && a.current_position != null) return { state: a.current_position, pct: true };
  return { state: ent.state, pct: a.unit_of_measurement === '%' };
}

function createHomeAssistant({ conf, onStatus }) {
  const ents = {};                                      // entity_id → { state, attributes }
  let missing = [], busy = false, block = null;         // block: nach abgelehntem Token nicht weiter anklopfen (HA kann die IP sperren)
  const get = (url, token, p, ms) => fetch(`${url}/api/${p}`, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, signal: AbortSignal.timeout(ms) });
  const why = (e) => (e.name === 'TimeoutError' ? 'Zeitüberschreitung' : (e.cause && e.cause.code) || e.message);
  const clear = () => { for (const k of Object.keys(ents)) delete ents[k]; };
  const http = (s) => (s === 401 || s === 403 ? 'Token wird nicht akzeptiert' : `HTTP ${s}`);

  async function poll(items) {
    const ids = [...new Set(items.map((x) => split(x).id))];
    if (busy || !ids.length) return;
    const { url, token } = conf(), key = url + '|' + token;
    if (!url || !token) { clear(); return onStatus(url ? 'kein Token eingetragen' : 'keine URL konfiguriert'); }
    if (block && block.key === key && Date.now() < block.until) return;
    busy = true;
    try {
      const miss = [];
      const one = async (id) => {
        const r = await get(url, token, 'states/' + encodeURIComponent(id), 6000);
        if (r.status === 404) { await r.arrayBuffer(); miss.push(id); delete ents[id]; return; }
        if (!r.ok) throw Object.assign(new Error(http(r.status)), { status: r.status });
        const e = await r.json();
        ents[id] = { state: e.state, attributes: e.attributes || {} };
      };
      await one(ids[0]);                                // erst eine Anfrage: bei falschem Token bleibt es bei einem Fehlversuch
      for (let i = 1; i < ids.length; i += 8) await Promise.all(ids.slice(i, i + 8).map(one));
      for (const k of Object.keys(ents)) if (!ids.includes(k)) delete ents[k];
      block = null; missing = miss;
      onStatus('ok', { found: ids.length - miss.length, total: ids.length, missing: miss });
    } catch (e) {
      clear();
      if (e.status === 401 || e.status === 403) block = { key, until: Date.now() + 600000 };
      onStatus(why(e));
    } finally { busy = false; }
  }
  return {
    poll,
    missing: () => missing,
    /** Rohwert oder undefined */
    read(item, field) { const e = ents[split(item).id]; return e ? pick(e, item, field) : { state: undefined }; },
    has: (item) => !!ents[split(item).id],
    /** alle Entitäten für die Auswahlliste */
    async items() {
      const { url, token } = conf(); if (!url || !token || (block && block.key === url + '|' + token && Date.now() < block.until)) return [];
      const r = await get(url, token, 'states', 15000);
      if (!r.ok) throw new Error(http(r.status));
      return (await r.json()).filter((e) => IS_HA.test(e.entity_id)).map((e) => {
        const a = e.attributes || {}, d = e.entity_id.split('.')[0], c = a.device_class || '', f = [];
        if (d === 'climate') { f.push('temp', 'setpoint', 'valve'); if (a.current_humidity != null) f.push('humidity'); }
        else if (d === 'binary_sensor') { if (/window|door|opening/.test(c)) f.push('window'); }
        else if (d === 'valve') f.push('valve');
        else if (c === 'temperature' || /°[CF]/.test(a.unit_of_measurement || '')) f.push(/number$/.test(d) ? 'setpoint' : 'temp', 'setpoint');
        else if (c === 'humidity') f.push('humidity');
        else if (a.unit_of_measurement === '%') f.push('valve');
        return { ref: 'ha:' + e.entity_id, label: String(a.friendly_name || ''), fields: f };
      });
    },
  };
}
module.exports = { createHomeAssistant, IS_HA };
