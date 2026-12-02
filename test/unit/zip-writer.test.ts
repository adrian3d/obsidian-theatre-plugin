import { describe, expect, it } from 'vitest';
import { createZip } from '../../src/zip-writer';
import { crc32, readCentralDirectory, readLocalEntries } from './helpers/unzip';

const enc = new TextEncoder();
const MIMETYPE = 'application/vnd.oasis.opendocument.text';
const LONG_XML = `<?xml version="1.0"?><root>${'<p>Être ou ne pas être</p>'.repeat(200)}</root>`;

const sample = () => createZip([
  { name: 'mimetype', data: enc.encode(MIMETYPE), compress: false },
  { name: 'content.xml', data: enc.encode(LONG_XML), compress: true },
]);

describe('createZip', () => {
  it('écrit la première entrée au tout début, sans champ extra ni compression : « mimetype » lisible à l’octet 30', () => {
    const zip = sample();
    const head = Buffer.from(zip.subarray(0, 38 + MIMETYPE.length));

    expect(head.readUInt32LE(0)).toBe(0x04034b50);
    expect(head.readUInt16LE(8)).toBe(0);
    expect(head.readUInt16LE(28)).toBe(0);
    expect(head.toString('latin1', 30, 38)).toBe('mimetype');
    expect(head.toString('latin1', 38)).toBe(MIMETYPE);
  });

  it('compresse en DEFLATE les entrées qui le demandent, et les restitue à l’identique', () => {
    const [mime, content] = readLocalEntries(sample());

    expect([mime.method, content.method]).toEqual([0, 8]);
    expect(content.compSize).toBeLessThan(LONG_XML.length);
    expect(content.data.toString('utf8')).toBe(LONG_XML);
    expect(mime.data.toString('utf8')).toBe(MIMETYPE);
  });

  it('calcule le CRC-32 des données non compressées', () => {
    const [entry] = readLocalEntries(createZip([{ name: 'a.txt', data: enc.encode('123456789'), compress: true }]));

    expect(entry.crc).toBe(0xCBF43926);
    expect(crc32(enc.encode('123456789'))).toBe(0xCBF43926);
  });

  it('date toutes les entrées du 1er janvier 1980 à minuit, sans drapeau', () => {
    const zip = Buffer.from(sample());

    expect([zip.readUInt16LE(6), zip.readUInt16LE(10), zip.readUInt16LE(12), zip.readUInt16LE(4)]).toEqual([0, 0, 0x2100, 20]);
  });

  it('termine par un répertoire central cohérent avec les en-têtes locaux', () => {
    const zip = sample();
    const local = readLocalEntries(zip);
    const central = readCentralDirectory(zip);

    expect(central.count).toBe(2);
    expect(central.entries.map(e => [e.name, e.method, e.localOffset, e.crc, e.compSize]))
      .toEqual(local.map(e => [e.name, e.method, e.offset, e.crc, e.compSize]));
    expect(central.entries.map(e => e.uncompSize)).toEqual([MIMETYPE.length, enc.encode(LONG_XML).length]);
    expect(central.offset + central.size).toBe(zip.length - 22);
  });

  it('lève le drapeau UTF-8 (bit 11) pour un nom non ASCII, et seulement pour lui', () => {
    const zip = createZip([
      { name: 'Scène.txt', data: enc.encode('x'), compress: false },
      { name: 'mimetype', data: enc.encode('y'), compress: false },
    ]);
    const local = readLocalEntries(zip);

    expect(local.map(e => [e.name, e.flags])).toEqual([['Scène.txt', 0x0800], ['mimetype', 0]]);
    expect(readCentralDirectory(zip).entries.map(e => e.flags)).toEqual([0x0800, 0]);
  });

  it('produit une archive vide de 22 octets sans entrée', () => {
    const zip = createZip([]);

    expect(zip.length).toBe(22);
    expect(readCentralDirectory(zip)).toEqual({ entries: [], count: 0, offset: 0, size: 0 });
  });
});
