'use strict';
/*
 * Steckbrief der Anlage (config/anlage.json) und Notizen (logs/notes.json).
 */
const crypto = require('crypto');

const PROFILE_DEFAULT = {
  geraet: { typ: '', modell: '', nennleistung_kw: null },
  waermequelle: '',                 // luft | sole | wasser | gas | oel | pellets | fernwaerme | sonstige
  puffer: { vorhanden: false, liter: null },
  speicher_liter: null,
  wohnflaeche_m2: null,
  baujahr: null,
  daemmstand: '',                   // z. B. unsaniert | teilsaniert | saniert | KfW55 | Passivhaus
  heizlast_kw: null,
  heizkreise: [],                   // { id, name, verteilung: fussboden|heizkoerper|gemischt, gemischt: bool, einzelraumregelung: bool }
  standort: { plz: '', lat: null, lon: null },
  strom: { tarif: '', sperrzeiten: '' },
  freitext: '',
};

const str = (x, n = 200) => (x == null ? '' : String(x).slice(0, n).trim());
const num = (x) => (x === '' || x == null || !Number.isFinite(Number(x)) ? null : Number(x));
const bool = (x) => x === true || x === 'true' || x === 'on' || x === 1;

function sanitizeProfile(p) {
  p = p || {};
  const g = p.geraet || {}, pu = p.puffer || {}, st = p.standort || {}, sm = p.strom || {};
  return {
    geraet: { typ: str(g.typ, 40), modell: str(g.modell, 80), nennleistung_kw: num(g.nennleistung_kw) },
    waermequelle: str(p.waermequelle, 30),
    puffer: { vorhanden: bool(pu.vorhanden), liter: num(pu.liter) },
    speicher_liter: num(p.speicher_liter),
    wohnflaeche_m2: num(p.wohnflaeche_m2),
    baujahr: num(p.baujahr),
    daemmstand: str(p.daemmstand, 80),
    heizlast_kw: num(p.heizlast_kw),
    heizkreise: (Array.isArray(p.heizkreise) ? p.heizkreise : []).slice(0, 6).map((h) => ({
      id: str(h.id, 20), name: str(h.name, 60), verteilung: str(h.verteilung, 20), gemischt: bool(h.gemischt), einzelraumregelung: bool(h.einzelraumregelung),
    })).filter((h) => h.id),
    standort: { plz: str(st.plz, 10), lat: num(st.lat), lon: num(st.lon) },
    strom: { tarif: str(sm.tarif, 120), sperrzeiten: str(sm.sperrzeiten, 200) },
    freitext: str(p.freitext, 4000),
  };
}

function writeJson(fs, path, file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2));
  fs.renameSync(file + '.tmp', file);
}

function createProfile({ file, notesFile, log, fs, path }) {
  const getProfile = () => {
    try { return sanitizeProfile({ ...PROFILE_DEFAULT, ...JSON.parse(fs.readFileSync(file, 'utf8')) }); }
    catch (_) { return sanitizeProfile(PROFILE_DEFAULT); }
  };
  const saveProfile = (p) => { const s = sanitizeProfile(p); writeJson(fs, path, file, s); log('Steckbrief der Anlage gespeichert.'); return s; };

  let notes = [];
  try { notes = JSON.parse(fs.readFileSync(notesFile, 'utf8')); if (!Array.isArray(notes)) notes = []; } catch (_) { notes = []; }
  const saveNotes = () => writeJson(fs, path, notesFile, notes);
  const cleanNote = (n, old) => {
    const text = str(n.text, 2000);
    if (!text) throw Object.assign(new Error('Text fehlt'), { status: 400 });
    const ts = n.ts != null && Number.isFinite(Number(n.ts)) ? Number(n.ts) : n.ts ? Date.parse(n.ts) : old ? old.ts : Date.now();
    return { id: old ? old.id : crypto.randomBytes(6).toString('hex'), ts: Number.isFinite(ts) ? ts : Date.now(), text,
      created: old ? old.created : Date.now(), updated: old ? Date.now() : undefined };
  };
  return {
    getProfile, saveProfile,
    notes: () => notes.slice().sort((a, b) => b.ts - a.ts),
    addNote: (n) => { const x = cleanNote(n); notes.push(x); saveNotes(); return x; },
    updateNote: (id, n) => {
      const i = notes.findIndex((x) => x.id === id);
      if (i < 0) throw Object.assign(new Error('Notiz nicht gefunden'), { status: 404 });
      notes[i] = cleanNote(n, notes[i]); saveNotes(); return notes[i];
    },
    deleteNote: (id) => {
      const i = notes.findIndex((x) => x.id === id);
      if (i < 0) throw Object.assign(new Error('Notiz nicht gefunden'), { status: 404 });
      notes.splice(i, 1); saveNotes();
    },
  };
}

module.exports = { createProfile, sanitizeProfile };
