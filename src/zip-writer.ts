/**
 * Minimal ZIP writer for ODT export.
 * Uses Node.js zlib (Electron built-in, desktop-only plugin).
 * Respects the ODT spec: mimetype must be first, stored (no compression).
 */

// zlib is an Electron built-in – marked external in esbuild config
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { deflateRawSync } = require('zlib') as typeof import('zlib');

export interface ZipEntry {
  name: string;
  data: Uint8Array;
  compress: boolean; // false = STORE, true = DEFLATE
}

// ---- CRC-32 ------------------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xFFFFFFFF;
  for (const b of data) crc = CRC_TABLE[(crc ^ b) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

// ---- Helpers ------------------------------------------------------------

function u16(buf: Uint8Array, off: number, v: number) {
  buf[off] = v & 0xFF; buf[off + 1] = (v >> 8) & 0xFF;
}
function u32(buf: Uint8Array, off: number, v: number) {
  buf[off] = v & 0xFF; buf[off + 1] = (v >> 8) & 0xFF;
  buf[off + 2] = (v >> 16) & 0xFF; buf[off + 3] = (v >> 24) & 0xFF;
}
function concat(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out   = new Uint8Array(total);
  let pos = 0;
  for (const a of arrays) { out.set(a, pos); pos += a.length; }
  return out;
}

// ---- Public API ---------------------------------------------------------

export function createZip(entries: ZipEntry[]): Uint8Array {
  const enc  = new TextEncoder();
  const parts: Uint8Array[] = [];
  const cdEntries: { nameBytes: Uint8Array; crc: number; compSize: number; uncompSize: number; method: number; flags: number; localOffset: number }[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes  = enc.encode(entry.name);
    const uncompData = entry.data;
    const uncompSize = uncompData.length;
    const crc        = crc32(uncompData);

    let compData: Uint8Array;
    let method: number;

    if (entry.compress) {
      const buf = deflateRawSync(Buffer.from(uncompData));
      compData  = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
      method    = 8; // DEFLATE
    } else {
      compData = uncompData;
      method   = 0; // STORE
    }

    const compSize = compData.length;
    // Bit 11 : nom en UTF-8. Sans lui, un lecteur peut lire « Scène » en CP437 ; les noms ASCII (ODT) n'en ont pas besoin.
    const flags    = /[^\x00-\x7f]/.test(entry.name) ? 0x0800 : 0;

    // Local file header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    lh[0] = 0x50; lh[1] = 0x4B; lh[2] = 0x03; lh[3] = 0x04; // signature
    u16(lh,  4, 20);         // version needed
    u16(lh,  6, flags);      // general purpose bit flag
    u16(lh,  8, method);     // compression method
    u16(lh, 10, 0);          // last mod file time
    u16(lh, 12, 0x2100);     // last mod file date (1980-01-01)
    u32(lh, 14, crc);
    u32(lh, 18, compSize);
    u32(lh, 22, uncompSize);
    u16(lh, 26, nameBytes.length);
    u16(lh, 28, 0);          // extra field length – MUST be 0 for mimetype
    lh.set(nameBytes, 30);

    cdEntries.push({ nameBytes, crc, compSize, uncompSize, method, flags, localOffset: offset });
    parts.push(lh, compData);
    offset += lh.length + compData.length;
  }

  // Central directory
  const cdParts: Uint8Array[] = [];
  const cdOffset = offset;

  for (const e of cdEntries) {
    const cd = new Uint8Array(46 + e.nameBytes.length);
    cd[0] = 0x50; cd[1] = 0x4B; cd[2] = 0x01; cd[3] = 0x02; // signature
    u16(cd,  4, 20);  u16(cd,  6, 20);               // version made by / needed
    u16(cd,  8, e.flags);                             // flags
    u16(cd, 10, e.method);
    u16(cd, 12, 0);   u16(cd, 14, 0x2100);            // time / date
    u32(cd, 16, e.crc);
    u32(cd, 20, e.compSize);
    u32(cd, 24, e.uncompSize);
    u16(cd, 28, e.nameBytes.length);
    u16(cd, 30, 0); u16(cd, 32, 0);                   // extra / comment
    u16(cd, 34, 0); u16(cd, 36, 0);                   // disk start / int attrs
    u32(cd, 38, 0);                                   // external attrs
    u32(cd, 42, e.localOffset);
    cd.set(e.nameBytes, 46);
    cdParts.push(cd);
    offset += cd.length;
  }

  // End of central directory (22 bytes)
  const cdSize = offset - cdOffset;
  const eocd   = new Uint8Array(22);
  eocd[0] = 0x50; eocd[1] = 0x4B; eocd[2] = 0x05; eocd[3] = 0x06; // signature
  u16(eocd,  4, 0); u16(eocd, 6, 0);               // disk numbers
  u16(eocd,  8, entries.length);
  u16(eocd, 10, entries.length);
  u32(eocd, 12, cdSize);
  u32(eocd, 16, cdOffset);
  u16(eocd, 20, 0);                                 // comment length

  return concat([...parts, ...cdParts, eocd]);
}
