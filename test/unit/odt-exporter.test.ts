import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { exportDoneNotice } from '../../src/export-notice';
import { writeOdt } from '../../src/odt-exporter';
import type { ExportOptions } from '../../src/script';
import type { LayoutOptions } from '../../src/layout';
import { readLocalEntries, unzipText } from './helpers/unzip';
import { SAMPLE_PLAY, exportOptions, presetOptions, sampleContext } from './helpers/sample-play';

vi.mock('../../src/export-notice');

const NBSP = '\u00A0';
let dir: string;
let count = 0;

beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'theatre-odt-')); });
afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });


async function exportOdt(options?: ExportOptions, raw = SAMPLE_PLAY, title?: string): Promise<{ file: string; xml: Record<string, string>; zip: Buffer }> {
  const file = path.join(dir, `piece-${++count}.odt`);
  const ctx = { ...sampleContext(raw), ...(title === undefined ? {} : { title }) };
  await writeOdt(ctx, file, 'William Shakespeare', options);
  const zip = fs.readFileSync(file);
  return { file, xml: unzipText(zip), zip };
}

const withLayout = (layout: Partial<LayoutOptions>, extras: Partial<Omit<ExportOptions, 'layout'>> = {}) =>
  exportOdt(exportOptions(layout, extras));

const paragraphs = (content: string) =>
  [...content.matchAll(/<text:(p|h) text:style-name="([^"]+)"(?: text:outline-level="(\d)")?>(.*?)<\/text:\1>/g)]
    .map(m => ({ tag: m[1], style: m[2], level: m[3] ? Number(m[3]) : null, xml: m[4] }));

const masterPage = (styles: string, name: string) =>
  styles.match(new RegExp(`<style:master-page style:name="${name}"[^>]*?(?:/>|>.*?</style:master-page>)`, 's'))?.[0] ?? '';

const pageLayout = (styles: string, name: string) =>
  styles.match(new RegExp(`<style:page-layout style:name="${name}">.*?</style:page-layout>`, 's'))?.[0] ?? '';

const style = (styles: string, name: string) =>
  styles.match(new RegExp(`<style:style style:name="${name}" .*?</style:style>`, 's'))?.[0] ?? '';

describe('writeOdt : fichier', () => {
  it('écrit le fichier au chemin donné et l’annonce par une notification', async () => {
    const { file } = await exportOdt();

    expect(fs.existsSync(file)).toBe(true);
    expect(exportDoneNotice).toHaveBeenCalledWith('odt', file);
  });

  it('ajoute l’extension .odt, ou la remet en minuscules', async () => {
    await writeOdt(sampleContext(), path.join(dir, 'sans-extension'), '');
    await writeOdt(sampleContext(), path.join(dir, 'MAJUSCULES.ODT'), '');

    expect(fs.existsSync(path.join(dir, 'sans-extension.odt'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'MAJUSCULES.odt'))).toBe(true);
    expect(exportDoneNotice).toHaveBeenLastCalledWith('odt', path.join(dir, 'MAJUSCULES.odt'));
  });

  it('crée les dossiers manquants', async () => {
    const file = path.join(dir, 'Exports', 'Hamlet', 'Hamlet.odt');

    await writeOdt(sampleContext(), file, '');

    expect(fs.existsSync(file)).toBe(true);
  });
});

describe('writeOdt : archive', () => {
  it('range les six fichiers dans l’ordre, « mimetype » en premier et non compressé', async () => {
    const { zip } = await exportOdt();
    const entries = readLocalEntries(zip);

    expect(entries.map(e => [e.name, e.method])).toEqual([
      ['mimetype', 0], ['META-INF/manifest.xml', 8], ['meta.xml', 8], ['settings.xml', 8], ['styles.xml', 8], ['content.xml', 8],
    ]);
    expect(entries[0]).toMatchObject({ offset: 0, extraLength: 0 });
    expect(entries[0].data.toString('utf8')).toBe('application/vnd.oasis.opendocument.text');
  });

  it('déclare les fichiers dans le manifeste', async () => {
    const { xml } = await exportOdt();

    for (const name of ['/', 'content.xml', 'styles.xml', 'meta.xml', 'settings.xml']) {
      expect(xml['META-INF/manifest.xml']).toContain(`manifest:full-path="${name}"`);
    }
  });

  it('écrit titre, auteur et générateur dans les métadonnées, échappés', async () => {
    const { xml } = await exportOdt(undefined, SAMPLE_PLAY, 'Roméo & Juliette <version 2>');

    expect(xml['meta.xml']).toContain('<dc:title>Roméo &amp; Juliette &lt;version 2&gt;</dc:title>');
    expect(xml['meta.xml']).toContain('<dc:creator>William Shakespeare</dc:creator>');
    expect(xml['meta.xml']).toContain('<meta:generator>Obsidian Théâtre Writer</meta:generator>');
    expect(xml['meta.xml']).toMatch(/<meta:creation-date>\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z<\/meta:creation-date>/);
  });
});

describe('writeOdt : styles', () => {
  it('définit tous les styles de paragraphe et de texte Theatre*', async () => {
    const { xml } = await exportOdt();
    const names = [...xml['styles.xml'].matchAll(/<style:style style:name="(\w+)" style:family="(\w+)"/g)].map(m => `${m[1]}:${m[2]}`);

    expect(names).toEqual([
      'TheatreTitle:paragraph', 'TheatreAuthor:paragraph', 'TheatreCharListHeading:paragraph', 'TheatreCharListItem:paragraph', 'TheatreAct:paragraph',
      'TheatreScene:paragraph', 'TheatreSceneAfterAct:paragraph', 'TheatreSceneCast:paragraph',
      'TheatreCharacter:paragraph', 'TheatreCharacterNumbered:paragraph', 'TheatreAside:paragraph',
      'TheatreDialogue:paragraph', 'TheatreVerse:paragraph', 'TheatreReply:paragraph', 'TheatreReplyNumbered:paragraph',
      'TheatreName:text', 'TheatreNumber:text', 'TheatreCue:paragraph', 'TheatreStage:paragraph', 'TheatreText:paragraph',
      'TheatreEmphasis:text', 'TheatreStrong:text', 'TheatreRunning:paragraph',
    ]);
  });

  it('fait des actes et des scènes des titres de niveaux 1 et 2', async () => {
    const { xml } = await exportOdt();

    expect(style(xml['styles.xml'], 'TheatreAct')).toContain('style:default-outline-level="1"');
    expect(style(xml['styles.xml'], 'TheatreScene')).toContain('style:default-outline-level="2"');
    expect(style(xml['styles.xml'], 'TheatreSceneAfterAct')).toContain('style:default-outline-level="2"');
  });

  it('déclare les pages maîtresses Standard, TheatreOpening et TheatreFirst, qui reviennent à Standard', async () => {
    const { xml } = await exportOdt();
    const s = xml['styles.xml'];

    expect(masterPage(s, 'Standard')).toMatch(/^<style:master-page style:name="Standard" style:page-layout-name="TheatrePage">/);
    expect(masterPage(s, 'TheatreOpening')).toMatch(/^<style:master-page style:name="TheatreOpening" style:page-layout-name="TheatrePageOpening" style:next-style-name="Standard">/);
    expect(masterPage(s, 'TheatreFirst')).toBe('<style:master-page style:name="TheatreFirst" style:page-layout-name="TheatrePageFirst" style:next-style-name="Standard"/>');
  });

  it.each([
    ['manuscript', '21.00cm', '29.70cm'],
    ['edition', '14.80cm', '21.00cm'],
    ['submission', '21.00cm', '29.70cm'],
    ['us', '21.59cm', '27.94cm'],
    ['prompt-book', '21.00cm', '29.70cm'],
  ])('« %s » : pages de %s × %s', async (id, width, height) => {
    const { xml } = await exportOdt(exportOptions(presetOptions(id)));

    for (const name of ['TheatrePage', 'TheatrePageOpening', 'TheatrePageFirst']) {
      expect(pageLayout(xml['styles.xml'], name)).toContain(`fo:page-width="${width}" fo:page-height="${height}" style:print-orientation="portrait"`);
    }
  });

  it('« Manuscrit » : marges de la page selon la présence d’en-tête et de pied', async () => {
    const { xml } = await exportOdt();
    const s = xml['styles.xml'];

    expect(pageLayout(s, 'TheatrePage')).toContain('fo:margin-top="1.80cm" fo:margin-bottom="1.30cm" fo:margin-left="3.00cm" fo:margin-right="3.00cm"/>');
    expect(pageLayout(s, 'TheatrePage')).toContain('<style:header-style><style:header-footer-properties fo:min-height="0cm" fo:margin-bottom="0.80cm"/></style:header-style>');
    expect(pageLayout(s, 'TheatrePageOpening')).toContain('fo:margin-top="3.00cm" fo:margin-bottom="1.30cm"');
    expect(pageLayout(s, 'TheatrePageOpening')).not.toContain('header-style');
    expect(pageLayout(s, 'TheatrePageFirst')).toContain('fo:margin-top="3.00cm" fo:margin-bottom="2.50cm"');
    expect(pageLayout(s, 'TheatrePageFirst')).not.toMatch(/header-style|footer-style/);
  });

  it('« Cahier de régie » : la colonne de notes élargit la marge droite et porte un filet', async () => {
    const { xml } = await exportOdt(exportOptions(presetOptions('prompt-book')));

    expect(pageLayout(xml['styles.xml'], 'TheatrePage'))
      .toContain('fo:margin-left="2.60cm" fo:margin-right="7.70cm" fo:padding-right="0.5cm" fo:border-right="0.5pt solid #999999"/>');
  });

  it('saute une page avant chaque scène qui ne suit pas un acte, avec « sceneNewPage »', async () => {
    const us = (await exportOdt(exportOptions(presetOptions('us')))).xml['styles.xml'];
    const manuscript = (await exportOdt()).xml['styles.xml'];

    expect(style(us, 'TheatreScene')).toContain('fo:break-before="page"');
    expect(style(us, 'TheatreSceneAfterAct')).not.toContain('break-before');
    expect(style(manuscript, 'TheatreScene')).not.toContain('break-before');
  });

  it('règle police, taille et interligne par défaut selon la mise en page', async () => {
    const us = (await exportOdt(exportOptions(presetOptions('us')))).xml['styles.xml'];
    const edition = (await exportOdt(exportOptions(presetOptions('edition')))).xml['styles.xml'];

    expect(us).toContain('<style:paragraph-properties fo:line-height="115%" fo:hyphenation-ladder-count="no-limit"/>');
    expect(us).toContain(`fo:font-size="12pt" style:font-name="'Liberation Mono'" fo:font-family="'Liberation Mono'"`);
    expect(edition).toContain(`fo:font-size="10.5pt" style:font-name="'Liberation Serif'"`);
    expect(edition).toContain('fo:hyphenate="true"');
  });

  it('écrit les noms en capitales grasses ou en petites capitales', async () => {
    const manuscript = (await exportOdt()).xml['styles.xml'];
    const edition = (await exportOdt(exportOptions(presetOptions('edition')))).xml['styles.xml'];

    expect(style(manuscript, 'TheatreName')).toContain('<style:text-properties fo:text-transform="uppercase" fo:letter-spacing="0.05cm" fo:font-weight="bold"/>');
    expect(style(edition, 'TheatreName')).toContain('<style:text-properties fo:font-variant="small-caps" fo:letter-spacing="0.03cm"/>');
    expect(style(edition, 'TheatreCharacter')).toContain('fo:text-align="center"');
  });

  it('place les numéros de vers sur une tabulation droite au bout de la ligne', async () => {
    const { xml } = await exportOdt();

    expect(style(xml['styles.xml'], 'TheatreVerse')).toContain('<style:tab-stop style:position="7.00cm" style:type="right"/>');
  });

  it('retient la feuille de styles complète du manuscrit', async () => {
    const { xml } = await exportOdt();

    expect(xml['styles.xml']).toMatchSnapshot();
  });
});

describe('writeOdt : en-tête et pied de page', () => {
  const ACT   = '<text:span text:style-name="TheatreEmphasis"><text:chapter text:display="name" text:outline-level="1"/></text:span>';
  const SCENE = '<text:span text:style-name="TheatreEmphasis"><text:chapter text:display="name" text:outline-level="2"/></text:span>';
  const TITLE = '<text:span text:style-name="TheatreEmphasis"><text:title/></text:span>';
  const PAGE  = '<text:page-number text:select-page="current"/>';
  const band  = (l: string, c: string, r: string) => `<text:p text:style-name="TheatreRunning">${l}<text:tab/>${c}<text:tab/>${r}</text:p>`;

  it('« Manuscrit » : acte et scène centrés en en-tête, numéro centré en pied, numéro seul à l’ouverture d’un acte', async () => {
    const s = (await exportOdt()).xml['styles.xml'];

    expect(masterPage(s, 'Standard')).toBe('<style:master-page style:name="Standard" style:page-layout-name="TheatrePage">'
      + `<style:header>${band('', `${ACT} — ${SCENE}`, '')}</style:header><style:footer>${band('', PAGE, '')}</style:footer></style:master-page>`);
    expect(masterPage(s, 'TheatreOpening')).toBe('<style:master-page style:name="TheatreOpening" style:page-layout-name="TheatrePageOpening" style:next-style-name="Standard">'
      + `<style:footer>${band('', PAGE, '')}</style:footer></style:master-page>`);
  });

  it.each([
    ['edition', band(TITLE, '', `${ACT} — ${SCENE}`), band('', PAGE, '')],
    ['submission', band(TITLE, '', `${ACT} — ${SCENE}`), band('', PAGE, '')],
    ['prompt-book', band(TITLE, '', `${ACT} — ${SCENE}`), band('', '', PAGE)],
    ['us', band('', '', PAGE), null],
  ])('« %s » : en-tête et pied de la page courante', async (id, header, footer) => {
    const standard = masterPage((await exportOdt(exportOptions(presetOptions(id)))).xml['styles.xml'], 'Standard');

    expect(standard).toContain(`<style:header>${header}</style:header>`);
    if (footer) expect(standard).toContain(`<style:footer>${footer}</style:footer>`);
    else expect(standard).not.toContain('<style:footer>');
  });

  it('écrit les champs chapitre dans le pied quand le titre courant y est placé', async () => {
    const standard = masterPage((await withLayout({ runningHeads: 'footer', runningTitle: false })).xml['styles.xml'], 'Standard');

    expect(standard).not.toContain('<style:header>');
    expect(standard).toContain(`<style:footer>${band('', `${ACT} — ${SCENE}`, PAGE)}</style:footer>`);
  });

  it('n’écrit que le champ de scène pour une pièce sans actes', async () => {
    const raw = '# Courte pièce\n\n### Scène 1\n\n**HAMLET :** Seul.';
    const standard = masterPage((await exportOdt(undefined, raw)).xml['styles.xml'], 'Standard');

    expect(standard).toContain(`<style:header>${band('', SCENE, '')}</style:header>`);
  });

  it('n’écrit ni en-tête ni pied sans titre courant ni numéro de page', async () => {
    const s = (await withLayout({ runningHeads: 'none', pageNumber: 'none' })).xml['styles.xml'];

    expect(masterPage(s, 'Standard')).toBe('<style:master-page style:name="Standard" style:page-layout-name="TheatrePage"></style:master-page>');
    expect(pageLayout(s, 'TheatrePage')).not.toMatch(/header-style|footer-style/);
  });

  it('garde le numéro de page seul en ODT, même en style acte-scène-page', async () => {
    const s = (await exportOdt(exportOptions(presetOptions('us')))).xml['styles.xml'];

    expect(s).not.toContain('text:chapter');
    expect(masterPage(s, 'Standard')).toContain(PAGE);
  });
});

describe('writeOdt : contenu', () => {
  it('ouvre la page de titre et chaque acte par un style automatique qui change de page maîtresse', async () => {
    const content = (await exportOdt()).xml['content.xml'];

    expect(content).toContain('<style:style style:name="TheatreTitlePage" style:family="paragraph" style:parent-style-name="TheatreTitle" style:master-page-name="TheatreFirst"/>');
    expect(content).toContain('<style:style style:name="TheatreActPage" style:family="paragraph" style:parent-style-name="TheatreAct" style:master-page-name="TheatreOpening"/>');
  });

  it('écrit titre, actes et scènes : titres de niveau 1 et 2, la scène qui suit un acte sans saut de page', async () => {
    const content = (await exportOdt()).xml['content.xml'];
    const heads = paragraphs(content).filter(p => p.tag === 'h' || p.style === 'TheatreTitlePage');

    expect(heads).toEqual([
      { tag: 'p', style: 'TheatreTitlePage', level: null, xml: "Le Château d'Elseneur" },
      { tag: 'h', style: 'TheatreActPage', level: 1, xml: 'Acte I - La terrasse' },
      { tag: 'h', style: 'TheatreSceneAfterAct', level: 2, xml: 'Scène 1 - Minuit' },
      { tag: 'h', style: 'TheatreScene', level: 2, xml: 'Scène 2 - Le spectre' },
      { tag: 'h', style: 'TheatreActPage', level: 1, xml: 'Acte II - Le cimetière' },
      { tag: 'h', style: 'TheatreSceneAfterAct', level: 2, xml: 'Scène 1 - La fosse' },
    ]);
  });

  it('« Manuscrit » : nom (TheatreCharacter) puis texte (TheatreDialogue, ou TheatreVerse dès deux vers)', async () => {
    const content = (await exportOdt()).xml['content.xml'];

    expect(paragraphs(content).slice(3, 9)).toEqual([
      { tag: 'p', style: 'TheatreStage', level: null, xml: '(La nuit. Une terrasse devant le château.)' },
      { tag: 'p', style: 'TheatreCharacter', level: null, xml: 'HAMLET' },
      { tag: 'p', style: 'TheatreDialogue', level: null, xml: "<text:span text:style-name=\"TheatreEmphasis\">(s'approchant)</text:span> Qui va là ? Répondez-moi." },
      { tag: 'p', style: 'TheatreCharacter', level: null, xml: 'POLONIUS' },
      { tag: 'p', style: 'TheatreVerse', level: null, xml: "Monseigneur, c'est moi.<text:line-break/><text:span text:style-name=\"TheatreEmphasis\">(À part.)</text:span> Il ne me reconnaît pas." },
      { tag: 'p', style: 'TheatreCharacter', level: null, xml: 'HAMLET' },
    ]);
    expect(content).toContain('<text:p text:style-name="TheatreVerse">Être ou ne pas être, voilà la question :<text:line-break/>Est-il plus noble');
  });

  it('écrit la suite d’une réplique interrompue sans nom, et le gras en TheatreStrong', async () => {
    const content = (await exportOdt()).xml['content.xml'];

    expect(content).toContain('<text:p text:style-name="TheatreStage">(Elle sort.)</text:p>\n    <text:p text:style-name="TheatreDialogue">Mais je reviendrai.</text:p>');
    expect(content).toContain('<text:p text:style-name="TheatreDialogue"><text:span text:style-name="TheatreStrong">Silence</text:span>, monseigneur.</text:p>');
  });

  it('« Format anglo-saxon » : la didascalie d’ouverture sur sa ligne en TheatreAside', async () => {
    const content = (await exportOdt(exportOptions(presetOptions('us')))).xml['content.xml'];

    expect(content).toContain('<text:p text:style-name="TheatreCharacter">HAMLET</text:p>\n'
      + "    <text:p text:style-name=\"TheatreAside\">(s'approchant)</text:p>\n"
      + '    <text:p text:style-name="TheatreDialogue">Qui va là ? Répondez-moi.</text:p>');
  });

  it('« Édition » : nom en petites capitales suivi de la didascalie, vers numérotés 5 et 10 sur tabulation', async () => {
    const content = (await exportOdt(exportOptions(presetOptions('edition'), { includeSceneCast: true }))).xml['content.xml'];

    expect(content).toContain('<text:p text:style-name="TheatreCharacter">Hamlet, <text:span text:style-name="TheatreEmphasis">s\'approchant</text:span></text:p>');
    expect(content).toContain('Les coups et les flèches de la fortune outrageante,<text:tab/><text:span text:style-name="TheatreNumber">5</text:span><text:line-break/>');
    expect(content).toContain("Je n'ai rien vu.<text:tab/><text:span text:style-name=\"TheatreNumber\">10</text:span><text:line-break/>Rien entendu.");
    expect(content).toContain('<text:p text:style-name="TheatreSceneCast">Hamlet, Polonius, Ophélie</text:p>');
    expect(content).toContain('<text:p text:style-name="TheatreStage">Entre le SPECTRE.</text:p>');
  });

  it('« Cahier de régie » : numéro de réplique en retrait négatif (TheatreCharacterNumbered), pas pour la suite', async () => {
    const content = (await exportOdt(exportOptions(presetOptions('prompt-book')))).xml['content.xml'];
    const numbered = paragraphs(content).filter(p => p.style === 'TheatreCharacterNumbered');

    expect(numbered.map(p => p.xml.match(/TheatreNumber">(\d+)</)?.[1])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(numbered[0].xml).toBe('<text:span text:style-name="TheatreNumber">1</text:span><text:tab/>HAMLET, <text:span text:style-name="TheatreEmphasis">s\'approchant</text:span>');
    expect(paragraphs(content).some(p => p.style === 'TheatreCharacter')).toBe(false);
  });

  it('écrit « 1. » devant un nom centré numéroté, sans retrait négatif', async () => {
    const content = (await withLayout({ namePosition: 'center', numbering: 'replies' })).xml['content.xml'];

    expect(content).toContain('<text:p text:style-name="TheatreCharacter"><text:span text:style-name="TheatreNumber">1.</text:span> HAMLET</text:p>');
  });

  it('écrit nom et texte dans un seul paragraphe TheatreReply quand le nom est en tête de réplique', async () => {
    const content = (await withLayout({ namePosition: 'inline', openingAside: 'own-line' })).xml['content.xml'];

    expect(content).toContain('<text:p text:style-name="TheatreReply"><text:span text:style-name="TheatreName">HAMLET</text:span> <text:span text:style-name="TheatreEmphasis">(s\'approchant)</text:span>. — Qui va là ? Répondez-moi.</text:p>');
    expect(content).toContain('<text:p text:style-name="TheatreReply"><text:span text:style-name="TheatreName">OPHÉLIE</text:span>. — Je n\'ai rien vu.<text:line-break/>Rien entendu.</text:p>');
    expect(content).toContain('<text:p text:style-name="TheatreDialogue">Mais je reviendrai.</text:p>');
    expect(content).not.toContain('TheatreCharacter');
  });

  it('écrit la didascalie « with-name » dans le nom et numérote en TheatreReplyNumbered', async () => {
    const content = (await withLayout({ namePosition: 'inline', openingAside: 'with-name', numbering: 'replies' })).xml['content.xml'];

    expect(content).toContain('<text:p text:style-name="TheatreReplyNumbered"><text:span text:style-name="TheatreNumber">1</text:span><text:tab/>'
      + '<text:span text:style-name="TheatreName">HAMLET, <text:span text:style-name="TheatreEmphasis">s\'approchant</text:span></text:span>. — Qui va là ? Répondez-moi.</text:p>');
  });

  it('n’écrit pas de tiret pour un nom sans texte en tête de réplique', async () => {
    const content = (await exportOdt(exportOptions({ namePosition: 'inline' }), '**HAMLET :**\n\n*Il se tait.*')).xml['content.xml'];

    expect(content).toContain('<text:p text:style-name="TheatreReply"><text:span text:style-name="TheatreName">HAMLET</text:span>.</text:p>');
  });

  it('écrit la liste des personnages après le titre', async () => {
    const content = (await withLayout({}, { includeCharacterList: true, characterListOrder: 'cast' })).xml['content.xml'];

    expect(paragraphs(content).slice(0, 6).map(p => [p.style, p.xml])).toEqual([
      ['TheatreTitlePage', "Le Château d'Elseneur"],
      ['TheatreCharListHeading', 'Personnages'],
      ['TheatreCharListItem', 'HAMLET, prince de Danemark'],
      ['TheatreCharListItem', 'OPHÉLIE, fille de Polonius'],
      ['TheatreCharListItem', 'POLONIUS'],
      ['TheatreCharListItem', 'LE FOSSOYEUR, personnage muet'],
    ]);
  });

  it('écrit un paragraphe libre en TheatreText', async () => {
    const content = (await exportOdt(undefined, 'Un prologue *murmuré*.')).xml['content.xml'];

    expect(content).toContain('<text:p text:style-name="TheatreText">Un prologue <text:span text:style-name="TheatreEmphasis">murmuré</text:span>.</text:p>');
  });

  it('échappe &, < et " avant de traduire le Markdown', async () => {
    const content = (await exportOdt(undefined, '**TOM & JERRY :** "Fromage" <ou> **pain** & *rire*')).xml['content.xml'];

    expect(content).toContain('<text:p text:style-name="TheatreCharacter">TOM &amp; JERRY</text:p>');
    expect(content).toContain('<text:p text:style-name="TheatreDialogue">&quot;Fromage&quot; &lt;ou&gt; <text:span text:style-name="TheatreStrong">pain</text:span> &amp; <text:span text:style-name="TheatreEmphasis">rire</text:span></text:p>');
  });

  it('applique la typographie française avant l’échappement XML', async () => {
    const content = (await withLayout({}, { frenchTypography: true })).xml['content.xml'];

    expect(content).toContain(`<text:p text:style-name="TheatreDialogue">«${NBSP}Parle${NBSP}»… je t’écoute.</text:p>`);
    expect(content).toContain('<text:p text:style-name="TheatreTitlePage">Le Château d’Elseneur</text:p>');
  });

  it('applique aussi la typographie française au titre des métadonnées, comme au document', async () => {
    const { xml } = await withLayout({}, { frenchTypography: true });

    expect(xml['meta.xml']).toContain('<dc:title>Le Château d’Elseneur</dc:title>');
  });

  it('n’utilise pas TheatreTitlePage pour une pièce sans titre', async () => {
    const content = (await exportOdt(undefined, '## Acte I\n\n### Scène 1\n\n**HAMLET :** Seul.')).xml['content.xml'];

    expect(content).not.toContain('text:style-name="TheatreTitlePage"');
    expect(paragraphs(content)[0]).toEqual({ tag: 'h', style: 'TheatreActPage', level: 1, xml: 'Acte I' });
  });

  it('texte d’un rôle : la réplique d’appel en paragraphe TheatreCue, nom du personnage compris, vers séparés par « / »', async () => {
    const content = (await exportOdt(exportOptions({}, { role: 'OPHÉLIE' }))).xml['content.xml'];

    expect(content).toContain('<text:p text:style-name="TheatreCue"><text:span text:style-name="TheatreName">HAMLET</text:span>\u00a0: … fin ? / Mourir, dormir ; / Rien de plus.</text:p>');
    expect(content).not.toContain('TheatreCharacter">POLONIUS');
  });

  it('exporte sans options avec le manuscrit, sans liste ni typographie', async () => {
    const content = (await exportOdt()).xml['content.xml'];

    expect(content).not.toContain('TheatreCharListHeading">');
    expect(content).toContain('&quot;Parle&quot;... je t\'écoute.');
    expect(content).toContain('<text:p text:style-name="TheatreCharacter">HAMLET</text:p>');
  });

  it.each(['manuscript', 'edition'])('retient le contenu complet avec le modèle « %s »', async id => {
    const content = (await exportOdt(exportOptions(presetOptions(id), { includeCharacterList: true, includeSceneCast: true, frenchTypography: true }))).xml['content.xml'];

    expect(content).toMatchSnapshot();
  });
});
