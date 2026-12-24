'use strict';
/*
 * Benachrichtigungen: Regeln werden bei jeder Abfrage geprüft, gesendet wird über ntfy, Telegram, Webhook oder E-Mail.
 * Jede Lage wird einmal gemeldet; „wieder in Ordnung“ folgt, wenn sie vorbei ist.
 */
const { createArchive } = require('./archive');
const { dayOf } = require('./history');
const MIN = 60000;
const f1 = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
const DAYS = { so: 0, mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6, su: 0, tu: 2, we: 3, th: 4 };

function createNotify({ config, title, file, onAdd, log, fs, path }) {
  const archive = createArchive({ file, keyOf: (e) => `${e.ts}|${e.art}`, log, fs, path });
  let list = [], st = {};
  try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); list = Array.isArray(d.liste) ? d.liste : []; st = d.lage && typeof d.lage === 'object' ? d.lage : {}; } catch (_) {}
  const since = {};                                     // Beginn einer Lage (nur im Speicher)
  const start = Date.now();
  let auxDay = null, auxMs = 0, lastTick = null, dis = null;
  function save() {
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify({ liste: list, lage: st })); fs.renameSync(file + '.tmp', file); }
    catch (e) { log(`Meldungen konnten nicht gespeichert werden: ${e.code || e.message}`); }
  }
  async function post(url, body, headers) {
    const r = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
  }
  const CH = {
    ntfy: (c, m) => post(c.url, m.text, { Title: `=?UTF-8?B?${Buffer.from(m.titel).toString('base64')}?=`, Priority: m.wichtig ? 'high' : 'default', ...(c.token ? { Authorization: 'Bearer ' + c.token } : {}) }),
    telegram: (c, m) => post(`https://api.telegram.org/bot${c.token}/sendMessage`, JSON.stringify({ chat_id: c.chat, text: `${m.titel}\n${m.text}` }), { 'Content-Type': 'application/json' }),
    webhook: (c, m) => post(c.url, JSON.stringify({ titel: m.titel, text: m.text, art: m.art, wichtig: m.wichtig, zeit: new Date(m.ts).toISOString() }), { 'Content-Type': 'application/json' }),
    async mail(c, m) {
      const port = c.port || 587, t = require('nodemailer').createTransport({ host: c.server, port, secure: port === 465, requireTLS: port !== 465 && !!c.benutzer, connectionTimeout: 15000, greetingTimeout: 15000,
        ...(c.benutzer ? { auth: { user: c.benutzer, pass: c.passwort } } : {}) });
      await t.sendMail({ from: c.von || c.benutzer, to: c.an_adresse, subject: m.titel, text: m.text });
    },
  };
  const ready = { ntfy: (c) => c.url, telegram: (c) => c.token && c.chat, webhook: (c) => c.url, mail: (c) => c.server && c.an_adresse && (c.von || c.benutzer) };
  // Zugangsdaten stehen bei manchen Diensten in der Adresse: nie in Fehlertexte übernehmen
  const why = (e) => (e.name === 'TimeoutError' ? 'keine Antwort' : e.responseCode ? `Mailserver: ${e.responseCode}` : /^HTTP \d+$/.test(e.message) ? e.message : (e.cause && e.cause.code) || e.code || 'nicht erreichbar');
  async function deliver(m, tries = 3) {
    const k = config.get().meldungen.kanaele, res = {};
    await Promise.all(Object.keys(CH).filter((n) => k[n].an).map(async (n) => {
      if (!ready[n](k[n])) { res[n] = 'unvollständig'; return; }
      for (let i = 0; i < tries; i++) {
        try { await CH[n](k[n], m); res[n] = 'ok'; return; } catch (e) { res[n] = why(e); if (i < tries - 1) await new Promise((r) => setTimeout(r, [5000, 60000][i])); }
      }
      log(`Meldung über ${n} fehlgeschlagen: ${res[n]}`);
    }));
    return res;
  }
  function send(art, titel, text, wichtig) {
    const m = { ts: Date.now(), art, titel: `${title}: ${titel}`, text, wichtig: !!wichtig };
    const e = { ts: m.ts, art, titel, text, wichtig: m.wichtig, kanaele: {} };
    list.push(e); archive.trim(list, 1000); save(); if (onAdd) onAdd(e);
    log(`Meldung: ${titel}`);
    deliver(m).then((r) => { e.kanaele = r; save(); });
  }
  /** Lage merken: on() einmal melden, Entwarnung bei Ende */
  function state(id, active, on, off) {
    if (active && !st[id]) { st[id] = Date.now(); on(); save(); }
    else if (!active && st[id]) { delete st[id]; if (off) off(); save(); }
  }
  const lasting = (id, cond, ms) => { if (!cond) { delete since[id]; return false; } since[id] = since[id] || Date.now(); return Date.now() - since[id] >= ms; };

  /** ctx: { ok, error, raw, values, rooms, roomsError, db } */
  function check(ctx) {
    const R = config.get().meldungen.regeln, now = Date.now(), v = ctx.values || {}, raw = ctx.raw || {};
    const dt = lastTick ? Math.min(MIN * 5, now - lastTick) : 0; lastTick = now;
    if (R.daten.an) {
      const ms = Math.max(2, R.daten.minuten) * MIN;
      state('daten', lasting('daten', !ctx.ok, ms), () => send('daten', 'Keine Daten von EMS-ESP', `Seit ${R.daten.minuten} Minuten keine Werte. ${ctx.error || ''}`.trim(), true), () => send('daten', 'EMS-ESP liefert wieder Daten', 'Die Verbindung steht wieder.'));
      state('raumdaten', lasting('raumdaten', !!ctx.roomsError, ms * 2), () => send('daten', 'Keine Raumdaten', `Quelle openHAB: ${ctx.roomsError}`), () => send('daten', 'Raumdaten sind wieder da', 'openHAB liefert wieder Werte.'));
      state('db', lasting('db', ctx.db === false, 60 * MIN), () => send('daten', 'Datenbank nicht erreichbar', 'Seit einer Stunde. Es wird weiter in Dateien gespeichert und später nachgetragen.'), () => send('daten', 'Datenbank ist wieder erreichbar', 'Fehlende Daten werden nachgetragen.'));
    }
    if (!ctx.ok) return;
    const aux = !!(v.auxHeater || v.auxStep1 || v.auxStep2 || v.auxStep3), day = dayOf(now), disOn = ctx.disinfecting === true;
    if (auxDay !== day) { auxDay = day; auxMs = 0; delete st.heizstab; }
    if (aux && !disOn) auxMs += dt;
    if (R.heizstab.an) state('heizstab', auxMs >= R.heizstab.minuten * MIN || (!!st.heizstab && auxDay === day), () => send('heizstab', 'Heizstab läuft ungewöhnlich lange',
      `Heute schon ${Math.round(auxMs / MIN)} Minuten (ohne thermische Desinfektion).${v.outdoorTemp != null ? ` Außen ${f1(v.outdoorTemp)} °C.` : ''}`));
    if (R.raum_kalt.an) for (const r of ctx.rooms || []) {
      const cold = r.temp != null && r.setpoint != null && !r.window && r.temp < r.setpoint - R.raum_kalt.kelvin, id = 'kalt:' + r.id;
      const warmAgain = r.temp != null && r.setpoint != null && r.temp > r.setpoint - R.raum_kalt.kelvin + 0.3;
      state(id, st[id] ? !warmAgain : lasting(id, cold, R.raum_kalt.stunden * 60 * MIN), () => send('raum_kalt', `${r.name} ist zu kalt`, `${f1(r.temp)} °C bei Soll ${f1(r.setpoint)} °C, seit mindestens ${R.raum_kalt.stunden} Stunden.`), () => send('raum_kalt', `${r.name} ist wieder warm genug`, `${f1(r.temp)} °C.`));
    }
    // thermische Desinfektion: Lauf auswerten, ausgefallenen Lauf erkennen
    const low = Number(raw['boiler.dhw.curtemp2'] ?? raw['boiler.dhw.storagetemp2']), top = v.dhwTemp;
    if (disOn) { dis = dis || { start: now, low: null, top: null }; if (Number.isFinite(low)) dis.low = Math.max(dis.low ?? -99, low); if (top != null) dis.top = Math.max(dis.top ?? -99, top); }
    else if (dis) {
      const best = dis.low ?? dis.top; st.letzteDesinfektion = now;
      if (R.desinfektion.an && best != null && best < R.desinfektion.temp - 0.5) send('desinfektion', 'Thermische Desinfektion nicht erfolgreich',
        `Der Speicher erreichte ${dis.low != null ? 'unten ' : ''}nur ${f1(best)} °C statt ${f1(R.desinfektion.temp)} °C.${dis.top != null && dis.low != null ? ` Oben waren es ${f1(dis.top)} °C.` : ''}`, true);
      dis = null; save();
    }
    const auto = /^(an|on|ein|true|1)$/i.test(String(raw['thermostat.dhw.disinfecting'] ?? '')), dow = DAYS[String(raw['thermostat.dhw.disinfectday'] ?? '').trim().toLowerCase().slice(0, 2)], tm = Number(raw['thermostat.dhw.disinfecttime']);
    if (R.desinfektion.an && auto && Number.isFinite(tm)) {
      const d = new Date(now), due = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() + tm * MIN;
      const today = dow == null || dow === d.getDay();
      if (today && start < due - 5 * MIN && now > due + 180 * MIN && !dis && !((st.letzteDesinfektion || 0) > due - 60 * MIN) && st.desinfAusfall !== day) {
        st.desinfAusfall = day; send('desinfektion', 'Thermische Desinfektion ist ausgefallen', 'Sie war für heute eingeplant, ist aber nicht gelaufen.', true);
      }
    }
  }
  return {
    check,
    event(e) { if (e.group === 'fault' && config.get().meldungen.regeln.stoerung.an) send('stoerung', `Störung ${e.action}`, `${e.name}: ${e.reason || ''}`.trim(), true); },
    test: async () => { const r = await deliver({ ts: Date.now(), art: 'test', titel: `${title}: Testmeldung`, text: 'Die Benachrichtigungen funktionieren.', wichtig: false }, 1); if (!Object.keys(r).length) throw Object.assign(new Error('Kein Kanal eingeschaltet'), { status: 400 }); return r; },
    list: (n) => list.slice(-n).reverse(), all: () => archive.all(list), total: () => list.length + archive.count(),
    rev: () => (list.length ? `${list.length + archive.count()}:${list[list.length - 1].ts}` : '0'),
  };
}
module.exports = { createNotify };
