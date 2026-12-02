import { inflateRawSync } from 'node:zlib';

export interface UnzippedEntry {
  name:        string;
  method:      number;
  flags:       number;
  extraLength: number;
  offset:      number;
  crc:         number;
  compSize:    number;
  data:        Buffer;
}

export interface CentralEntry { name: string; method: number; flags: number; crc: number; compSize: number; uncompSize: number; localOffset: number }

const LOCAL_SIG   = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;
const END_SIG     = 0x06054b50;

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(data: Uint8Array): number {
  let crc = 0xFFFFFFFF;
  for (const b of data) crc = CRC_TABLE[(crc ^ b) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

export function readLocalEntries(zip: Uint8Array): UnzippedEntry[] {
  const buf = Buffer.from(zip.buffer, zip.byteOffset, zip.byteLength);
  const entries: UnzippedEntry[] = [];
  let pos = 0;
  while (pos + 30 <= buf.length && buf.readUInt32LE(pos) === LOCAL_SIG) {
    const flags       = buf.readUInt16LE(pos + 6);
    const method      = buf.readUInt16LE(pos + 8);
    const crc         = buf.readUInt32LE(pos + 14);
    const compSize    = buf.readUInt32LE(pos + 18);
    const nameLength  = buf.readUInt16LE(pos + 26);
    const extraLength = buf.readUInt16LE(pos + 28);
    const name        = buf.toString('utf8', pos + 30, pos + 30 + nameLength);
    const start       = pos + 30 + nameLength + extraLength;
    const raw         = buf.subarray(start, start + compSize);
    const data        = method === 8 ? inflateRawSync(raw) : Buffer.from(raw);
    entries.push({ name, method, flags, extraLength, offset: pos, crc, compSize, data });
    pos = start + compSize;
  }
  return entries;
}

export function readCentralDirectory(zip: Uint8Array): { entries: CentralEntry[]; count: number; offset: number; size: number } {
  const buf = Buffer.from(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = buf.length - 22;
  if (buf.readUInt32LE(end) !== END_SIG) throw new Error('fin de répertoire central introuvable');
  const count  = buf.readUInt16LE(end + 10);
  const size   = buf.readUInt32LE(end + 12);
  const offset = buf.readUInt32LE(end + 16);
  const entries: CentralEntry[] = [];
  let pos = offset;
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(pos) !== CENTRAL_SIG) throw new Error(`entrée centrale ${i} invalide`);
    const nameLength = buf.readUInt16LE(pos + 28);
    entries.push({
      method:      buf.readUInt16LE(pos + 10),
      flags:       buf.readUInt16LE(pos + 8),
      crc:         buf.readUInt32LE(pos + 16),
      compSize:    buf.readUInt32LE(pos + 20),
      uncompSize:  buf.readUInt32LE(pos + 24),
      localOffset: buf.readUInt32LE(pos + 42),
      name:        buf.toString('utf8', pos + 46, pos + 46 + nameLength),
    });
    pos += 46 + nameLength + buf.readUInt16LE(pos + 30) + buf.readUInt16LE(pos + 32);
  }
  return { entries, count, offset, size };
}

export function unzipText(zip: Uint8Array): Record<string, string> {
  return Object.fromEntries(readLocalEntries(zip).map(e => [e.name, e.data.toString('utf8')]));
}
