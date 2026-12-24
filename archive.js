'use strict';
/*
 * Archiv für die Protokolle: Die .json-Dateien halten nur die neuesten Einträge (sie werden bei jedem
 * Ereignis neu geschrieben). Was darüber hinausgeht, wandert hierher – eine Zeile je Eintrag, nur
 * angehängt, nie gelöscht. events.json → events-archiv.ndjson usw.
 */
function createArchive({ file, keyOf, log, fs, path }) {
  const arch = file.replace(/\.json$/, '') + '-archiv.ndjson';
  let count = null;
  function read() {
    let txt = '';
    try { txt = fs.readFileSync(arch, 'utf8'); } catch (_) { count = 0; return []; }
    const seen = new Set(), out = [];
    for (const l of txt.split('\n')) {
      if (!l) continue;
      let e; try { e = JSON.parse(l); } catch (_) { continue; }
      const k = keyOf(e);
      if (seen.has(k)) continue;                       // nach einem Absturz doppelt angehängt
      seen.add(k); out.push(e);
    }
    count = out.length;
    return out;
  }
  return {
    file: arch,
    /** hängt Einträge an; false, wenn das nicht ging (dann dürfen sie nicht aus der .json entfernt werden) */
    append(list) {
      if (!list.length) return true;
      try {
        fs.mkdirSync(path.dirname(arch), { recursive: true });
        if (count === null) read();
        fs.appendFileSync(arch, list.map((e) => JSON.stringify(e) + '\n').join(''));
        count += list.length;
        return true;
      } catch (e) { log(`Archiv ${path.basename(arch)} konnte nicht geschrieben werden: ${e.code || e.message}`); return false; }
    },
    /** verschiebt überzählige (älteste) Einträge von list ins Archiv */
    trim(list, max) {
      const over = list.length - max;
      if (over > 0 && this.append(list.slice(0, over))) list.splice(0, over);
    },
    /** Archiv und aktuelle Einträge zusammen, älteste zuerst */
    all(list) {
      if (this.count() === 0) return list;
      const old = read(), have = new Set(list.map(keyOf));
      return old.filter((e) => !have.has(keyOf(e))).concat(list);
    },
    count() { if (count === null) read(); return count; },
    clear() { try { fs.unlinkSync(arch); } catch (_) {} count = 0; },
  };
}
module.exports = { createArchive };
