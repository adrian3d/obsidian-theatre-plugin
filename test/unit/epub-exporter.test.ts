import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { exportDoneNotice } from '../../src/export-notice';
import { bookId, epubArchive, writeEpub } from '../../src/epub-exporter';
import { epubCss } from '../../src/epub/css';
import type { ExportOptions } from '../../src/script';
import type { LayoutOptions } from '../../src/layout';
import { readLocalEntries, unzipText } from './helpers/unzip';
import { SAMPLE_PLAY, SAMPLE_TITLE, exportOptions, presetOptions, sampleContext } from './helpers/sample-play';

vi.mock('../../src/export-notice');

const MODIFIED = new Date('2026-12-02T10:20:30.456Z');
let dir: string;

beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'theatre-epub-')); });
afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });

function book(options: ExportOptions = exportOptions(), raw = SAMPLE_PLAY, author = 'William Shakespeare', title?: string) {
  const ctx = { ...sampleContext(raw), ...(title === undefined ? {} : { title }) };
  const zip = epubArchive(ctx, author, options, MODIFIED);
  return { zip, files: unzipText(zip) };
}

const withLayout = (layout: Partial<LayoutOptions>, extras: Partial<Omit<ExportOptions, 'layout'>> = {}) =>
  book(exportOptions(layout, extras));

const parts = (files: Record<string, string>) => Object.keys(files).filter(n => /^OEBPS\/partie-\d+\.xhtml$/.test(n));
const sectionsOf = (xhtml: string) => [...xhtml.matchAll(/<section id="([^"]+)">\n<(h\d|p) class="([^"]+)">([^<]*)/g)]
  .map(m => [m[1], m[3], m[4]]);

describe('writeEpub : fichier', () => {
  it('écrit le fichier, ajoute ou corrige l’extension .epub, et l’annonce', async () => {
    await writeEpub(sampleContext(), path.join(dir, 'sans-extension'), '', exportOptions());
    await writeEpub(sampleContext(), path.join(dir, 'Exports', 'MAJUSCULES.EPUB'), '', exportOptions());

    expect(fs.existsSync(path.join(dir, 'sans-extension.epub'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'Exports', 'MAJUSCULES.epub'))).toBe(true);
    expect(exportDoneNotice).toHaveBeenLastCalledWith('epub', path.join(dir, 'Exports', 'MAJUSCULES.epub'));
  });
});

describe('epubArchive : paquet', () => {
  it('commence par « mimetype », non compressé, puis le conteneur, le paquet, les tables, la feuille de style et le texte', () => {
    const { zip } = book();
    const entries = readLocalEntries(zip);

    expect(entries.map(e => [e.name, e.method])).toEqual([
      ['mimetype', 0], ['META-INF/container.xml', 8], ['OEBPS/content.opf', 8], ['OEBPS/nav.xhtml', 8],
      ['OEBPS/toc.ncx', 8], ['OEBPS/style.css', 8],
      ['OEBPS/partie-1.xhtml', 8], ['OEBPS/partie-2.xhtml', 8], ['OEBPS/partie-3.xhtml', 8],
    ]);
    expect(entries[0]).toMatchObject({ offset: 0, extraLength: 0 });
    expect(entries[0].data.toString('utf8')).toBe('application/epub+zip');
  });

  it('le conteneur désigne le paquet', () => {
    expect(book().files['META-INF/container.xml'])
      .toContain('<rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>');
  });

  it('décrit le livre : identifiant, titre et auteur échappés, langue, date de modification à la seconde', () => {
    const opf = book(exportOptions(), SAMPLE_PLAY, 'Tom & Jerry', 'Roméo & Juliette <2>').files['OEBPS/content.opf'];

    expect(opf).toContain(`<dc:identifier id="uid">${bookId('Roméo & Juliette <2>', 'Tom & Jerry')}</dc:identifier>`);
    expect(opf).toContain('<dc:title>Roméo &amp; Juliette &lt;2&gt;</dc:title>');
    expect(opf).toContain('<dc:creator>Tom &amp; Jerry</dc:creator>');
    expect(opf).toContain('<dc:language>fr</dc:language>');
    expect(opf).toContain('<meta property="dcterms:modified">2026-12-02T10:20:30Z</meta>');
  });

  it('sans auteur, n’écrit pas de créateur', () => {
    expect(book(exportOptions(), SAMPLE_PLAY, '').files['OEBPS/content.opf']).not.toContain('dc:creator');
  });

  it('suit la typographie du texte dans le titre des métadonnées', () => {
    const opf = book(exportOptions({}, { frenchTypography: true })).files['OEBPS/content.opf'];

    expect(opf).toContain('<dc:title>Le Château d’Elseneur</dc:title>');
  });

  it('déclare chaque partie dans le manifeste et la lit dans l’ordre', () => {
    const opf = book().files['OEBPS/content.opf'];

    expect(opf).toContain('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>');
    expect(opf).toContain('<item id="css" href="style.css" media-type="text/css"/>');
    expect(opf).toContain('<item id="p3" href="partie-3.xhtml" media-type="application/xhtml+xml"/>');
    expect(opf).toContain('<spine toc="ncx">\n    <itemref idref="p1"/>\n    <itemref idref="p2"/>\n    <itemref idref="p3"/>\n  </spine>');
  });
});

describe('bookId', () => {
  it('donne un URN UUID (version 5) stable pour le même titre et le même auteur', () => {
    const id = bookId(SAMPLE_TITLE, 'William Shakespeare');

    expect(id).toMatch(/^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(bookId(SAMPLE_TITLE, 'William Shakespeare')).toBe(id);
    expect(bookId(SAMPLE_TITLE, 'Autre')).not.toBe(id);
  });
});

describe('epubArchive : parties', () => {
  it('ouvre une partie pour le début, puis pour chaque acte, scènes comprises', () => {
    const { files } = book();

    expect(parts(files).map(p => sectionsOf(files[p]))).toEqual([
      [['debut', 'title', "Le Château d'Elseneur"]],
      [['s1', 'act', 'Acte I - La terrasse'], ['s2', 'scene', 'Scène 1 - Minuit'], ['s3', 'scene', 'Scène 2 - Le spectre']],
      [['s4', 'act', 'Acte II - Le cimetière'], ['s5', 'scene', 'Scène 1 - La fosse']],
    ]);
  });

  it('une scène par partie quand chaque scène commence une page ; la première reste avec son acte', () => {
    const { files } = withLayout({ sceneNewPage: true });

    expect(parts(files).map(p => sectionsOf(files[p]).map(s => s[0]))).toEqual([['debut'], ['s1', 's2'], ['s3'], ['s4', 's5']]);
  });

  it('sans acte ni scène, toute la pièce tient en une partie', () => {
    const { files } = book(exportOptions(), '# Monologue\n\n**HAMLET :** Seul.\n');

    expect(parts(files)).toEqual(['OEBPS/partie-1.xhtml']);
    expect(files['OEBPS/nav.xhtml']).toContain(`<li><a href="partie-1.xhtml#debut">Le Château d'Elseneur</a></li>`);
  });

  it('chaque partie est un document XHTML titré, relié à la feuille de style', () => {
    const page = book().files['OEBPS/partie-2.xhtml'];

    expect(page).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<!DOCTYPE html>\n<html xmlns="http:\/\/www.w3.org\/1999\/xhtml"/);
    expect(page).toContain('<title>Acte I - La terrasse</title>');
    expect(page).toContain('<link rel="stylesheet" type="text/css" href="style.css"/>');
  });

  it('écrit un XHTML sans entité nommée ni balise ouverte, et sans les repères de page du PDF', () => {
    const { files } = withLayout({ numbering: 'verses' }, { frenchTypography: true, includeCharacterList: true, includeSceneCast: true });
    const text = parts(files).map(p => files[p]).join('\n');

    expect(text).toContain('<br/>');
    expect(text).not.toMatch(/<br>|&nbsp;|data-act/);
    expect(text).toContain('<p class="character">HAMLET</p>');
  });

  it('exporte le texte d’un rôle avec ses répliques d’appel', () => {
    const { files } = book(exportOptions({}, { role: 'OPHÉLIE' }));
    const text = parts(files).map(p => files[p]).join('\n');

    expect(text).toContain('<p class="cue"><span class="name">HAMLET</span>&#160;: ');
  });
});

describe('epubArchive : tables des matières', () => {
  it('range les scènes sous leur acte', () => {
    expect(book().files['OEBPS/nav.xhtml']).toContain([
      '<nav epub:type="toc" id="toc">',
      '<h1>Table des matières</h1>',
      '<ol>',
      `  <li><a href="partie-1.xhtml#debut">Le Château d'Elseneur</a></li>`,
      '  <li><a href="partie-2.xhtml#s1">Acte I - La terrasse</a>',
      '    <ol>',
      '      <li><a href="partie-2.xhtml#s2">Scène 1 - Minuit</a></li>',
      '      <li><a href="partie-2.xhtml#s3">Scène 2 - Le spectre</a></li>',
      '    </ol>',
      '  </li>',
      '  <li><a href="partie-3.xhtml#s4">Acte II - Le cimetière</a>',
      '    <ol>',
      '      <li><a href="partie-3.xhtml#s5">Scène 1 - La fosse</a></li>',
      '    </ol>',
      '  </li>',
      '</ol>',
      '</nav>',
    ].join('\n'));
  });

  it('reprend la même table pour les liseuses EPUB 2, numérotée dans l’ordre de lecture', () => {
    const ncx = book().files['OEBPS/toc.ncx'];
    const points = [...ncx.matchAll(/<navPoint id="n(\d)" playOrder="(\d)"><navLabel><text>([^<]+)<\/text><\/navLabel><content src="([^"]+)"/g)]
      .map(m => [m[2], m[3], m[4]]);

    expect(points).toEqual([
      ['1', "Le Château d'Elseneur", 'partie-1.xhtml#debut'],
      ['2', 'Acte I - La terrasse', 'partie-2.xhtml#s1'],
      ['3', 'Scène 1 - Minuit', 'partie-2.xhtml#s2'],
      ['4', 'Scène 2 - Le spectre', 'partie-2.xhtml#s3'],
      ['5', 'Acte II - Le cimetière', 'partie-3.xhtml#s4'],
      ['6', 'Scène 1 - La fosse', 'partie-3.xhtml#s5'],
    ]);
    expect(ncx).toContain('<meta name="dtb:depth" content="2"/>');
    expect(ncx).toContain(`<meta name="dtb:uid" content="${bookId(SAMPLE_TITLE, 'William Shakespeare')}"/>`);
  });
});

describe('epubCss', () => {
  it('laisse la taille du texte à la liseuse : tailles relatives, police générique', () => {
    const css = epubCss(presetOptions('manuscript'));

    expect(css).not.toMatch(/\d+(pt|mm)\b/);
    expect(css).toContain('font-family: Georgia, "Times New Roman", serif;');
    expect(css).toContain('.act { text-align: center; font-size: 1.33em;');
  });

  it('garde la proportion des retraits dans la largeur du texte imprimé', () => {
    const css = epubCss(presetOptions('manuscript'));

    expect(css).toContain('margin-left: 33.3%; margin-right: 20%;');
  });

  it('réserve les marges des numéros seulement quand le texte est numéroté', () => {
    expect(epubCss(presetOptions('manuscript'))).toContain('body { font-family: Georgia, "Times New Roman", serif; line-height: 1.5; margin: 0; }');
    expect(epubCss({ ...presetOptions('manuscript'), numbering: 'replies' })).toContain('line-height: 1.5; margin: 0 2.5em; }');
  });
});
