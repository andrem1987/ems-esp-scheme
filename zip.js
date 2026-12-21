'use strict';
/*
 * Minimaler ZIP-Schreiber ohne Abhängigkeiten, der direkt in einen Stream schreibt.
 * Jede Datei wird mit Deflate komprimiert (kleine Inhalte mit zlib.deflateRawSync,
 * große Inhalte als Folge von Teilstücken über zlib.createDeflateRaw), CRC32 und Größen
 * stehen im Datendeskriptor hinter der Datei (Bit 3), daher muss nichts vorab bekannt sein.
 * Dateinamen in UTF-8 (Bit 11). Kein ZIP64 – Einzeldateien und Paket bleiben unter 4 GB.
 */
const zlib = require('zlib');
const { once } = require('events');

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf, crc = 0) {
  let c = (crc ^ 0xffffffff) >>> 0;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function dosTime(d) {
  return {
    time: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | (Math.floor(d.getSeconds() / 2) & 31),
    date: (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31),
  };
}
const FLAGS = 0x0808;   // Datendeskriptor + UTF-8-Namen

class ZipWriter {
  constructor(out) {
    this.out = out;
    this.offset = 0;
    this.entries = [];
  }
  async write(buf) {
    this.offset += buf.length;
    if (!this.out.write(buf)) await once(this.out, 'drain');
  }
  /** source: String, Buffer oder (async) Iterable aus Strings/Buffern */
  async addFile(name, source, mtime = new Date()) {
    const nameBuf = Buffer.from(name, 'utf8');
    const { time, date } = dosTime(mtime);
    const start = this.offset;
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(FLAGS, 6); h.writeUInt16LE(8, 8);
    h.writeUInt16LE(time, 10); h.writeUInt16LE(date, 12);
    // CRC und Größen = 0, stehen im Datendeskriptor
    h.writeUInt16LE(nameBuf.length, 26); h.writeUInt16LE(0, 28);
    await this.write(Buffer.concat([h, nameBuf]));

    let crc = 0, usize = 0, csize = 0;
    if (typeof source === 'string' || Buffer.isBuffer(source)) {
      const raw = Buffer.isBuffer(source) ? source : Buffer.from(source, 'utf8');
      crc = crc32(raw); usize = raw.length;
      const comp = zlib.deflateRawSync(raw, { level: 6 });
      csize = comp.length;
      await this.write(comp);
    } else {
      const d = zlib.createDeflateRaw({ level: 6 });
      const pending = [];
      d.on('data', (c) => { csize += c.length; pending.push(c); });
      const ended = new Promise((res, rej) => { d.on('end', res); d.on('error', rej); });
      const drainOut = async () => { while (pending.length) await this.write(pending.shift()); };
      for await (const chunk of source) {
        if (chunk == null || chunk === '') continue;
        const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
        crc = crc32(b, crc); usize += b.length;
        if (!d.write(b)) await once(d, 'drain');
        await drainOut();
      }
      d.end();
      await ended;
      await drainOut();
    }
    const dd = Buffer.alloc(16);
    dd.writeUInt32LE(0x08074b50, 0); dd.writeUInt32LE(crc, 4); dd.writeUInt32LE(csize, 8); dd.writeUInt32LE(usize, 12);
    await this.write(dd);
    this.entries.push({ nameBuf, time, date, crc, csize, usize, start });
  }
  async finish() {
    const cdStart = this.offset;
    for (const e of this.entries) {
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(FLAGS, 8); c.writeUInt16LE(8, 10);
      c.writeUInt16LE(e.time, 12); c.writeUInt16LE(e.date, 14); c.writeUInt32LE(e.crc, 16); c.writeUInt32LE(e.csize, 20); c.writeUInt32LE(e.usize, 24);
      c.writeUInt16LE(e.nameBuf.length, 28); c.writeUInt16LE(0, 30); c.writeUInt16LE(0, 32); c.writeUInt16LE(0, 34); c.writeUInt16LE(0, 36);
      c.writeUInt32LE(0, 38); c.writeUInt32LE(e.start, 42);
      await this.write(Buffer.concat([c, e.nameBuf]));
    }
    const cdSize = this.offset - cdStart;
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 4); end.writeUInt16LE(0, 6);
    end.writeUInt16LE(this.entries.length, 8); end.writeUInt16LE(this.entries.length, 10);
    end.writeUInt32LE(cdSize, 12); end.writeUInt32LE(cdStart, 16); end.writeUInt16LE(0, 20);
    await this.write(end);
  }
}

module.exports = { ZipWriter, crc32 };
