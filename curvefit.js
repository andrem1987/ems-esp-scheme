'use strict';
/*
 * Heizkurve aus Messwerten: Der Regler rechnet je nach Gerät keine Gerade, sondern eine leicht gekrümmte Linie.
 *   Vorlauf-Soll = F + (Auslegung − F) × ((20 − gedämpfte Außentemp.) ÷ (20 − min. Außentemp.)) ^ p,  F = Fußpunkt + d
 * d und p werden an den aufgezeichneten Sollwerten bestimmt; d = 0 und p = 1 ist die Gerade.
 */
const LINE = { d: 0, p: 1 };
const TOL = 0.6;                                        // Regler rundet auf ganze Grad

function flowAt(K, model, des, ta) {
  const m = model || LINE, f = K.fuss + m.d, y = f + (des - f) * Math.pow(Math.max(0, (20 - ta) / (20 - K.tmin)), m.p);
  return K.max ? Math.min(y, K.max) : y;
}
/** Anteil, mit dem eine Änderung der Auslegungstemperatur bei ta im Vorlauf ankommt */
const share = (K, model, ta) => Math.pow(Math.max(0, (20 - ta) / (20 - K.tmin)), (model || LINE).p);

/** samples: [{ ta, y, fuss, des, tmin, max }] → { d, p, treffer, treffer_gerade, n, von, bis, angepasst } oder null */
function fitCurve(samples, minN) {
  const bins = new Map();
  let lo = Infinity, hi = -Infinity, n = 0;
  for (const s of samples) {
    if (s.max && s.y >= s.max - TOL) continue;          // am Maximum sagt der Wert nichts über die Form
    const ta = Math.round(s.ta * 10) / 10, y = Math.round(s.y * 10) / 10, k = [s.fuss, s.des, s.tmin, s.max, ta, y].join('|');
    const b = bins.get(k); if (b) b.n++; else bins.set(k, { fuss: s.fuss, tmin: s.tmin, max: s.max, des: s.des, ta, y, n: 1 });
    lo = Math.min(lo, ta); hi = Math.max(hi, ta); n++;
  }
  if (!n) return null;
  const list = [...bins.values()];
  const hits = (m) => list.reduce((a, b) => a + (Math.abs(flowAt(b, m, b.des, b.ta) - b.y) <= TOL ? b.n : 0), 0) / n * 100;
  const line = hits(LINE), base = { treffer_gerade: line, n, von: lo, bis: hi };
  if (n < minN || hi - lo < 3 || line >= 97) return { ...LINE, treffer: line, angepasst: false, ...base };
  let best = null;
  for (let d = -8; d <= 3; d += 0.5) for (let p = 0.6; p < 1.31; p += 0.05) {
    const m = { d, p: Math.round(p * 100) / 100 };
    if (list.some((b) => b.des <= b.fuss + d)) continue;
    let e = 0, w = 0;
    for (const b of list) { const g = Math.sqrt(b.n); e += g * (flowAt(b, m, b.des, b.ta) - b.y) ** 2; w += g; }
    // ohne klaren Vorteil möglichst nah an der Geraden bleiben
    e = e / w + 0.004 * ((d / 3) ** 2 + ((p - 1) / 0.2) ** 2);
    if (!best || e < best.e) best = { e, m };
  }
  const hit = best ? hits(best.m) : 0;
  return best && hit >= line + 3 ? { ...best.m, treffer: hit, angepasst: true, ...base } : { ...LINE, treffer: line, angepasst: false, ...base };
}
module.exports = { flowAt, share, fitCurve };
