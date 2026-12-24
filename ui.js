'use strict';
/*
 * Zustand der Oberfläche (config/ui.json): Einträge pro Seite, eingeklappte Karten, Parameter des Abgleichs.
 * Gilt für alle Geräte. Ohne Passwort änderbar, deshalb nur bekannte Schlüssel und kleine Werte.
 */
const KEY = /^(pageSize|fold|hb|view)\.[\w-]{1,60}$/;
const ok = (v) => typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (v && typeof v === 'object' && !Array.isArray(v) && JSON.stringify(v).length <= 2000);

function createUi({ file, fs, path, log }) {
  let data = {};
  try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); if (d && typeof d === 'object' && !Array.isArray(d)) data = d; } catch (_) {}
  return {
    get: () => data,
    set(patch) {
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw Object.assign(new Error('JSON-Objekt erwartet'), { status: 400 });
      const next = { ...data };
      for (const [k, v] of Object.entries(patch)) {
        if (!KEY.test(k) || !(v === null || ok(v))) throw Object.assign(new Error(`Ungültige Angabe: ${String(k).slice(0, 60)}`), { status: 400 });
        if (v === null) delete next[k]; else next[k] = v;
      }
      if (Object.keys(next).length > 300) throw Object.assign(new Error('Zu viele Einträge'), { status: 400 });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 1));
      fs.renameSync(file + '.tmp', file);
      data = next;
      return data;
    },
  };
}
module.exports = { createUi };
