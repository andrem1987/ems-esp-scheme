'use strict';
/**
 * Datum und Uhrzeit der Heizung über EMS-ESP stellen (Entität thermostat/datetime).
 * Schema von EMS-ESP: NTP | dd.mm.yyyy-hh:mm:ss-day(0-6)-dst(0/1), day: 0 = Montag … 6 = Sonntag, dst: 1 = Sommerzeit
 */
const p2 = (n) => String(n).padStart(2, '0');

/** Sommerzeit in der Zeitzone des Servers (Variable TZ) */
function isDst(d) {
  const off = (m) => new Date(d.getFullYear(), m, 1).getTimezoneOffset();
  return d.getTimezoneOffset() < Math.max(off(0), off(6));
}
function format(d) {
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}-${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}-${(d.getDay() + 6) % 7}-${isDst(d) ? 1 : 0}`;
}
/** Anzeige des Reglers („29.12.2026 15:50“, auch mit Sekunden oder Uhrzeit zuerst) als Zeitpunkt */
function parse(s) {
  const t = String(s ?? ''), a = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(t), b = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t);
  if (!a || !b) return null;
  const d = new Date(+a[3], a[2] - 1, +a[1], +b[1], +b[2], +(b[3] || 0));
  return Number.isNaN(d.getTime()) ? null : d;
}
/** Abweichung in ganzen Minuten, + = Heizung geht vor. Der Regler meldet nur Minuten. */
function deviation(text, now) {
  const d = parse(text);
  return d ? Math.round((Math.floor(d / 60000) - Math.floor(now / 60000))) : null;
}

function createClock({ baseUrl, token, timeout, demo, getState, readThermostat, log, wait = 2500, tries = 5 }) {
  let busy = false;
  const fail = (msg, status) => Object.assign(new Error(msg), { status });

  function status() {
    const s = getState(), now = new Date(), text = s.raw && s.raw['thermostat.datetime'];
    return {
      regler: text || null, gelesen: text ? s.ts : null, abweichung_min: text && s.ts ? deviation(text, s.ts) : null,
      server: now.getTime(), zeitzone: Intl.DateTimeFormat().resolvedOptions().timeZone, wert: format(now),
      moeglich: !demo && !!text && !!s.ok, demo: !!demo,
    };
  }

  /** art: 'zeit' = Zeit des Servers nach obigem Schema, 'ntp' = EMS-ESP nimmt seine eigene Zeit */
  async function set(art) {
    if (art !== 'zeit' && art !== 'ntp') throw fail('Unbekannte Zeitquelle', 400);
    if (demo) throw fail('Im Demo-Betrieb nicht möglich', 400);
    if (busy) throw fail('Die Uhrzeit wird gerade gestellt', 409);
    busy = true;
    try {
      const before = getState().raw['thermostat.datetime'] || null;
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      const value = art === 'ntp' ? 'ntp' : format(new Date());
      let res;
      try {
        res = await fetch(`${baseUrl}/api/thermostat/datetime`, { method: 'POST', headers, body: JSON.stringify({ value }), signal: AbortSignal.timeout(timeout) });
      } catch (e) {
        throw fail(e.name === 'TimeoutError' ? 'EMS-ESP hat nicht rechtzeitig geantwortet. Ob die Uhrzeit gestellt wurde, siehst du gleich an der Anzeige' : 'EMS-ESP ist nicht erreichbar', 502);
      }
      let msg = '';
      try { const t = await res.text(); try { msg = String(JSON.parse(t).message || ''); } catch (_) { msg = t; } } catch (_) {}
      if (!res.ok) {
        log(`Uhrzeit der Heizung: EMS-ESP antwortet mit HTTP ${res.status}${msg ? ' – ' + msg.slice(0, 120) : ''}`);
        // 401 nicht weiterreichen, sonst fragt die Oberfläche nach dem eigenen Passwort
        if (res.status === 401 || res.status === 403) throw fail('EMS-ESP erlaubt das Schreiben nicht. EMSESP_TOKEN muss der Token eines Administrators in EMS-ESP sein', 502);
        throw fail(`EMS-ESP hat die Uhrzeit nicht angenommen${msg ? ' (' + msg.slice(0, 120) + ')' : ''}`, 502);
      }
      log(`Uhrzeit der Heizung gestellt (${value}), vorher ${before || 'unbekannt'}.`);
      let regler = null, ok = false;
      for (let i = 0; i < tries && !ok; i++) {
        await new Promise((r) => setTimeout(r, wait));
        try {
          regler = await readThermostat();
          const d = deviation(regler, Date.now());
          ok = d != null && Math.abs(d) <= 1;
        } catch (_) {}
      }
      return { ok: true, gesendet: value, vorher: before, regler, bestaetigt: ok };
    } finally { busy = false; }
  }
  return { status, set };
}
module.exports = { createClock, format, parse, deviation, isDst };
