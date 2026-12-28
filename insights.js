'use strict';
/*
 * Auswertungen: Heizkurven-Assistent und Vorher/Nachher-Vergleich von Einstellungsänderungen.
 * Grundlage sind die Stundenwerte. Alles sind Vorschläge – die App ändert nichts an der Heizung.
 */
const { settingAt } = require('./analysis');
const { isNum } = require('./hours');
const { fitCurve, share } = require('./curvefit');
const HOUR = 3600000, DAY = 24 * HOUR;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const r1 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const de = (x, d = 1) => (x == null ? '–' : (Math.round(x * 10 ** d) / 10 ** d).toFixed(d).replace(/\.0$/, '').replace('.', ',').replace('-', '−'));
const r2 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);
const ROOM_SET = /^raum\.(.+)\.soll$/;
const CURVE = /^thermostat\.(hc\d+\.(designtemp|baseflowtemp|offsettemp|maxflowtemp)|minexttemp)$/;

function createInsights({ hours, settings, rooms, config, settingLabel }) {
  const leadRooms = (hc) => { const r = rooms().filter((x) => x.temp && (!hc || !x.circuit || x.circuit === hc)); const l = r.filter((x) => x.lead); return l.length ? l : r; };

  /* ------------------------------------------------ Heizkurven-Assistent */
  async function curve() {
    const now = Date.now(), at = settingAt(settings), cur = settings.current();
    const hc = Object.keys(cur).map((k) => /^thermostat\.(hc\d+)\.designtemp$/.exec(k)).filter(Boolean).map((m) => m[1])[0];
    if (!hc) return { ok: false, grund: 'EMS-ESP liefert keine Auslegungstemperatur (thermostat.hc1.designtemp). Der Assistent braucht eine außentemperaturgeführte Heizkurve.' };
    const p = `thermostat.${hc}.`, val = (k) => at(k, now);
    const K = { fuss: val(p + 'baseflowtemp') ?? 20, auslegung: val(p + 'designtemp'), tmin: val('thermostat.minexttemp') ?? -10, max: val(p + 'maxflowtemp'), offset: val(p + 'offsettemp') || 0 };
    const changes = settings.all().filter((c) => CURVE.test(c.key));
    const lastTs = changes.length ? changes[changes.length - 1].ts : 0;
    const from = Math.max(now - 14 * DAY, lastTs + 24 * HOUR);          // Fußbodenheizung: ersten Tag nach einer Änderung auslassen
    const all = await hours.range(now - 14 * DAY, now), ziel = config.get().ziel, lead = leadRooms(hc);
    const setKey = `raw.thermostat.${hc}.targetflowtemp`;
    const pt = (r) => { const v = r.v; return { t: r.t, ta: v.outdoorTempDamped ?? v.outdoorTemp, soll: v[setKey] ?? v[`hc.${hc}.flowSet`] ?? null, ist: v['lauf.flowTemp'] ?? null, rl: v['lauf.returnTemp'] ?? null, hcIst: v[`hc.${hc}.flowTemp`] ?? null,
      raum: mean(lead.map((x) => v[`room.${x.id}.temp`]).filter(isNum)), raumSoll: mean(lead.map((x) => v[`room.${x.id}.setpoint`]).filter(isNum)), ventil: mean(lead.map((x) => v[`room.${x.id}.valve`]).filter(isNum)) }; };
    const pts = all.map(pt).filter((x) => isNum(x.ta));
    const out = { ok: true, hc, kurve: K, ziel, raeume: lead.map((x) => x.name || x.id), seit: lastTs || null,
      punkte: pts.map((x) => ({ t: x.t, ta: r1(x.ta), soll: r1(x.soll), ist: r1(x.ist) })), hinweise: [], messung: null, vorschlag: null };
    if (K.auslegung == null || K.tmin >= 20) return { ...out, ok: false, grund: 'Werte der Heizkurve sind unvollständig.' };
    // Form der Kurve aus den Sollwerten der letzten 60 Tage, jeweils mit den damals gültigen Einstellungen
    const samples = [];
    for (const r of await hours.range(now - 60 * DAY, now)) {
      const y = r.v[setKey], ta = r.v.outdoorTempDamped;
      if (!isNum(y) || y <= 0 || !isNum(ta) || changes.some((c) => c.ts >= r.t - 600000 && c.ts < r.t + HOUR)) continue;
      const s = { ta, y: y - (at(p + 'offsettemp', r.t) || 0), fuss: at(p + 'baseflowtemp', r.t) ?? 20, des: at(p + 'designtemp', r.t), tmin: at('thermostat.minexttemp', r.t) ?? -10, max: at(p + 'maxflowtemp', r.t) };
      if (s.des != null && s.tmin < 20) samples.push(s);
    }
    const M = fitCurve(samples, 24);
    out.modell = M && { d: M.d, p: M.p, angepasst: M.angepasst, treffer: Math.round(M.treffer), stunden: M.n, von: r1(M.von), bis: r1(M.bis) };
    if (!lead.length) { out.hinweise.push('Ohne Raumtemperatur kann der Assistent nichts vorschlagen. Trage unter „Einstellungen → Räume“ mindestens einen Raum mit Temperatur ein, am besten als Führungsraum.'); return out; }
    const use = pts.filter((x) => x.t >= from && isNum(x.raum));
    // Nacht und früher Morgen: keine Sonne, wenig Fremdwärme
    const night = use.filter((x) => { const h = new Date(x.t).getHours(); return h >= 22 || h < 8; });
    const nh = night.length, tage = use.length / 24;
    if (nh < 9) {
      const eta = lastTs ? lastTs + 24 * HOUR + 24 * HOUR : null;
      out.wartet = { stunden: nh, bis: eta && eta > now ? eta : null };
      out.hinweise.push(lastTs && now - lastTs < 3 * DAY ? 'Die Kurve wurde gerade erst geändert. Fußbodenheizung und Estrich brauchen mindestens zwei Tage, bis sich die Räume eingependelt haben.' : 'Es liegen noch zu wenige Nachtstunden mit Raumtemperatur vor.');
      return out;
    }
    const m = (k) => mean(night.map((x) => x[k]).filter(isNum));
    const Ti = m('raum'), Ta = m('ta'), vl = m('hcIst') ?? m('ist'), rl = m('rl'), ventil = m('ventil'), sollR = m('raumSoll'), VLs = m('soll'), VLi = m('ist');
    out.messung = { stunden: nh, tage: r1(tage), raum: r2(Ti), raumSoll: r1(sollR), aussen: r1(Ta), vorlauf: r1(vl), ruecklauf: r1(rl), ventil: ventil == null ? null : Math.round(ventil * 100), sicher: tage >= 2 && nh >= 18 };
    // 1 K Raumtemperatur braucht mehr als 1 K Vorlauf, weil mit der Raumtemperatur auch der Wärmeverlust steigt
    const Tm = vl != null && rl != null && rl < vl ? (vl + rl) / 2 : vl != null ? vl - 2.5 : null;
    const faktor = Tm != null && Ti - Ta > 3 ? Math.min(2, Math.max(1, 1 + (Tm - Ti) / (Ti - Ta))) : 1.3;
    const mitte = (ziel.min + ziel.max) / 2, f = Math.max(0.25, share(K, M, Ta));
    let dR = Ti > ziel.max ? mitte - Ti : Ti < ziel.min ? mitte - Ti : 0;
    let dD = dR * faktor / f, grund;
    const zu = ventil != null && ventil < 0.7;
    const imZiel = Ti >= ziel.min - 0.15 && Ti <= ziel.max + 0.15;
    if (Ta > 14) { dD = 0; grund = 'Es ist zu mild, um die Heizkurve zu beurteilen. Unter 10 °C Außentemperatur wird der Vorschlag brauchbar.'; }
    else if (zu && Ti >= ziel.min - 0.15) { dD = Math.min(dD, -2); grund = `Die Ventile der Führungsräume waren nachts im Mittel nur ${Math.round(ventil * 100)} % offen. Die Kurve liefert also mehr Wärme als nötig, die Thermostate drosseln.`; }
    else if (zu) { dD = 0; grund = `Der Raum ist kühler als gewünscht, die Ventile sind aber nur ${Math.round(ventil * 100)} % offen. Hier begrenzt der Thermostat (Soll ${de(sollR)} °C), nicht die Heizkurve. Stelle zuerst den Thermostat höher.`; }
    else if (imZiel) { dD = 0; grund = `Mit ${de(Ti)} °C liegt der Raum im Zielbereich. Kurve so lassen.`; }
    else grund = `Nachts ${de(Ti)} °C statt ${de(ziel.min)}–${de(ziel.max)} °C, bei ${de(Ta)} °C außen.`;
    const voll = dD;
    dD = Math.max(-3, Math.min(3, Math.round(dD)));
    if (!dD && Math.abs(voll) > 0.2 && !imZiel && !zu) grund += ' Die Abweichung ist kleiner als ein Schritt der Auslegungstemperatur.';
    let neu = K.auslegung + dD;
    if (neu < K.fuss + 5) neu = Math.max(K.fuss + 5, Math.min(neu, K.auslegung));
    if (K.max && neu > K.max) { neu = Math.min(K.max, Math.max(neu, K.auslegung)); }
    out.vorschlag = { auslegung: neu, aenderung: neu - K.auslegung, gesamt: r1(voll), vorlauf_aenderung: r1((neu - K.auslegung) * f), faktor: r2(faktor), grund, schluessel: p + 'designtemp' };
    if (Math.abs(voll) > 3.5) out.hinweise.push(`Rechnerisch wären es ${de(Math.abs(voll))} °C. In Schritten von höchstens 3 °C vorgehen und jeweils zwei bis drei Tage warten.`);
    if (!out.messung.sicher) out.hinweise.push(`Erst ${de(tage)} ${de(tage) === '1' ? 'Tag' : 'Tage'} seit der letzten Änderung ausgewertet, der Vorschlag ist noch unsicher. Besser wird er ab zwei vollen Tagen.`);
    if (VLi != null && VLs != null && VLi - VLs > 1.2) out.hinweise.push(`Der Vorlauf liegt im Betrieb ${de(VLi - VLs)} °C über dem Soll. Der Kompressor läuft dann schon auf kleinster Stufe; eine niedrigere Kurve verkürzt vor allem die Laufzeiten, statt den Vorlauf zu senken.`);
    if (zu === false && ventil != null && Ti < ziel.min && VLi != null && VLs != null && VLi < VLs - 2) out.hinweise.push('Der Vorlauf erreicht das Soll nicht. Vor einer Änderung der Kurve prüfen, ob Mischer, Pumpe oder Verdichterleistung begrenzen.');
    const other = rooms().filter((x) => x.temp && !lead.includes(x));
    for (const x of other) {
      const t = mean(all.filter((r) => r.t >= from).map((r) => r.v[`room.${x.id}.temp`]).filter(isNum)), s = mean(all.filter((r) => r.t >= from).map((r) => r.v[`room.${x.id}.setpoint`]).filter(isNum)), ve = mean(all.filter((r) => r.t >= from).map((r) => r.v[`room.${x.id}.valve`]).filter(isNum));
      if (t != null && s != null && t < s - 0.5 && (ve == null || ve > 0.9)) out.hinweise.push(`${x.name || x.id}: ${de(t)} °C bei Soll ${de(s)} °C und offenem Ventil. ${neu < K.auslegung ? 'Mit niedrigerer Kurve wird der Raum noch kühler, hier hilft mehr Durchfluss am Verteiler.' : 'Hier hilft mehr Durchfluss am Verteiler.'}`);
    }
    // Neigung: hängt die Raumtemperatur von der Außentemperatur ab?
    const xs = night.map((x) => x.ta), span = Math.max(...xs) - Math.min(...xs);
    if (span >= 8 && nh >= 40) {
      const mx = mean(xs), my = Ti, b = night.reduce((s, x) => s + (x.ta - mx) * (x.raum - my), 0) / night.reduce((s, x) => s + (x.ta - mx) ** 2, 0);
      if (b > 0.06) out.hinweise.push('Bei Kälte wird es kühler als bei mildem Wetter: Die Kurve ist zu flach. Auslegungstemperatur erhöhen und Fußpunkt etwas senken.');
      if (b < -0.06) out.hinweise.push('Bei Kälte wird es wärmer als bei mildem Wetter: Die Kurve ist zu steil. Auslegungstemperatur senken und Fußpunkt etwas anheben.');
    } else out.hinweise.push(`Geprüft nur zwischen ${de(Math.min(...xs))} und ${de(Math.max(...xs))} °C außen. Ob die Steigung stimmt, zeigt erst ein größerer Temperaturbereich.`);
    if (K.offset) out.hinweise.push(`Parallelverschiebung ${de(K.offset)} °C ist eingestellt und in der gezeichneten Kurve nicht enthalten.`);
    return out;
  }

  /* ------------------------------------------------ Vorher / Nachher */
  function measure(rows, lead) {
    if (rows.length < 2) return null;
    const h = rows.length, V = (k) => rows.map((r) => r.v[k]).filter(isNum);
    // Zuwachs je Tag; Rücksprünge und unplausible Sprünge (Reglertausch, Reset) zählen nicht, Lücken schon
    const diff = (k) => {
      const a = rows.filter((r) => isNum(r.v[k])); if (a.length < 2) return null;
      let d = 0, dur = 0;
      for (let i = 1; i < a.length; i++) { const x = a[i].v[k] - a[i - 1].v[k], t = a[i].t - a[i - 1].t; if (x < 0 || x > 60 * t / HOUR) continue; d += x; dur += t; }
      return dur ? d / dur * DAY : null;
    };
    const ta = mean(V('outdoorTemp')), hdd = ta != null ? Math.max(0.5, 20 - ta) : null;
    const wh = diff('energyHeat'), eh = diff('energyConsHeat'), ah = diff('auxEnergyHeat'), ww = diff('energyDhw'), ew = diff('energyConsDhw'), aw = diff('auxEnergyDhw');
    const starts = diff('hpStarts') ?? diff('burnerStarts'), on = mean(V('genOn')), q = (a, b) => (a != null && b ? a / b : null);
    return { stunden: h, aussen: r1(ta), strom: r1(diff('energyConsTotal')), waerme_heizen: r1(wh), waerme_je_k: r2(q(wh, hdd)), strom_je_k: r2(eh != null ? q(eh + (ah || 0), hdd) : null),
      az_heizen: r2(eh != null ? q(wh, eh + (ah || 0)) : null), az_ww: r2(ew != null ? q(ww, ew + (aw || 0)) : null), waerme_ww: r1(ww), strom_ww: r1(ew != null ? ew + (aw || 0) : null), starts: r1(starts),
      laufzeit: starts ? r1(on * 1440 / starts) : null, heizstab: r2(mean(V('auxHeater')) != null ? mean(V('auxHeater')) * 24 : mean(V('auxStage')) == null ? null : rows.filter((r) => r.v.auxStage > 0).length / h * 24),
      vorlauf: r1(mean(V('lauf.flowTemp'))), ventil: r1((() => { const x = mean(lead.map((q) => mean(V(`room.${q.id}.valve`))).filter(isNum)); return x == null ? null : x * 100; })()), raum: r2(mean(lead.map((x) => mean(V(`room.${x.id}.temp`))).filter(isNum))), speicher: r1(mean(V('dhwTemp'))) };
  }
  /** Soll-Änderungen, die zählen: vorher und nachher mindestens 20 h unverändert (Zeitprogramme und Absenkungen fallen heraus) */
  function lastingRooms(ch, now) {
    const HOLD = 20 * HOUR, base = settings.baseline(), by = {}, out = new Set();
    for (const c of ch) if (ROOM_SET.test(c.key)) (by[c.key] = by[c.key] || []).push(c);
    for (const l of Object.values(by)) l.forEach((c, i) => {
      const from = i ? l[i - 1].ts : base ? base.ts : 0, to = i + 1 < l.length ? l[i + 1].ts : null;
      if (c.ts - from >= HOLD && (to == null || to - c.ts >= HOLD)) out.add(c);
    });
    return out;
  }
  async function compare(limit = 20) {
    const now = Date.now(), all = settings.all(), lasting = lastingRooms(all, now), groups = [];
    const lead = leadRooms(null), leadIds = new Set(lead.map((x) => x.id)), rid = (k) => { const m = ROOM_SET.exec(k); return m && m[1]; };
    // art: ww = Warmwasser, heizen = Heizung und Führungsräume, raum:<id> = Soll eines anderen Raums (begrenzt die Heizungsvergleiche nicht)
    for (const c of all) {
      const id = rid(c.key); if (id && !lasting.has(c)) continue;
      const art = id ? (leadIds.has(id) ? 'heizen' : 'raum') : /\.dhw\.|circ|disinf/i.test(c.key) ? 'ww' : 'heizen', g = groups.filter((x) => x.art === art).pop();
      if (g && c.ts - g.bis < 2 * HOUR) { g.bis = c.ts; g.liste.push(c); } else groups.push({ art, von: c.ts, bis: c.ts, liste: [c] });
    }
    const names = (g) => g.liste.map((c) => `${settingLabel(c)} ${c.old} → ${c.new}`), out = [];
    const touches = (x, g) => x.art === g.art && (g.art !== 'raum' || x.liste.some((c) => g.liste.some((d) => d.key === c.key)));
    for (const g of groups.slice(-limit).reverse()) {
      // ein anderer Raum wird durch Heizungsänderungen ebenso verfälscht: dort zählen beide als Grenze
      const same = groups.filter((x) => touches(x, g) || (g.art === 'raum' && x.art === 'heizen')), i = same.indexOf(g), prev = same[i - 1], next = same[i + 1];
      const settle = g.art === 'ww' ? 0 : 12 * HOUR;
      const a0 = Math.max(g.von - 7 * DAY, prev ? prev.bis + settle : 0), b0 = g.bis + settle, b1 = Math.min(now, g.bis + 7 * DAY + settle, next ? next.von : now);
      const A = await hours.range(a0, g.von - HOUR / 2), B = b1 > b0 ? await hours.range(b0, b1) : [];
      const enough = A.length >= 20 && B.length >= 20;
      const last = {}; for (const c of g.liste) last[c.key] = last[c.key] ? { ...last[c.key], new: c.new } : { ...c };
      // nur Räume verstellt: deren Temperatur zeigen, sonst die der Führungsräume
      const ids = [...new Set(g.liste.map((c) => rid(c.key)))], shown = ids.every(Boolean) ? rooms().filter((x) => ids.includes(x.id)) : lead;
      out.push({ ts: g.von, art: g.art, raeume: shown.map((x) => x.name || x.id), aenderungen: Object.values(last).map((c) => ({ key: c.key, label: settingLabel(c), alt: c.old, neu: c.new })),
        stunden: [A.length, B.length], laeuft: !next && now < g.bis + 7 * DAY + settle, vorher: enough ? measure(A, shown) : null, nachher: enough ? measure(B, shown) : null,
        parallel: groups.filter((x) => x !== g && !same.includes(x) && x.von > a0 && x.von < b1).flatMap(names) });
    }
    return out;
  }
  return { curve, compare };
}
module.exports = { createInsights };
