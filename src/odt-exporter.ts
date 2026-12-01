/**
 * Export ODT (OpenDocument Text) — format pièce de théâtre
 *
 * Structure du fichier ODT (ZIP) :
 *   mimetype            (STORE, premier entrée, pas d'extra fields)
 *   META-INF/manifest.xml
 *   meta.xml
 *   settings.xml
 *   styles.xml          (styles de paragraphe Theatre*)
 *   content.xml         (contenu parsé)
 */

import { App, Notice, TFile } from 'obsidian';
import type { Block } from './types';
import { parseDocument, countCharacterLines } from './parser';
import { createZip } from './zip-writer';
import { assemblePlay, playTitle, resolvePlay } from './assembler';
import { nameKey, parseCast, type CastMember } from './cast';
import { frenchTypography } from './typography';

// Retire les caractères interdits dans un nom de fichier
function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|#\[\]]/g, '-').replace(/\s+/g, ' ').trim();
}

/** Contexte transmis à la modale, puis à writeOdt(). */
export interface ExportContext {
  raw: string;
  title: string;
  cast: CastMember[];
  defaultFilename: string; // sans extension
  outputDir: string;       // chemin vault du dossier de destination
}

/** Options choisies par l'utilisateur dans la modale d'export. */
export interface ExportOptions {
  includeCharacterList:  boolean;
  characterListOrder:    'cast' | 'appearance' | 'lines';
  includeSceneCast:      boolean;                // personnages présents au début de chaque scène
  frenchTypography:      boolean;
}

/**
 * Phase 1 — Collecte les données (pièce assemblée ou fichier seul)
 * et calcule le nom de fichier par défaut.
 * N'écrit rien sur disque.
 */
export async function prepareExport(app: App, file: TFile): Promise<ExportContext> {
  const play = resolvePlay(app, file);
  const cast = play.castFile
    ? parseCast(app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages)
    : [];

  if (play.root) {
    const title = await playTitle(app, play.root);
    return {
      raw:             await assemblePlay(app, play.root),
      title,
      cast,
      defaultFilename: sanitizeFilename(title || play.root.name),
      outputDir:       play.root.path,
    };
  }

  const raw   = await app.vault.read(file);
  const title = parseDocument(raw).find(b => b.type === 'title')?.text ?? file.basename;
  return {
    raw,
    title,
    cast,
    defaultFilename: sanitizeFilename(title || file.basename),
    outputDir:       file.parent?.path ?? '',
  };
}

/**
 * Phase 2 — Génère et écrit le fichier ODT.
 * `outputAbsPath` : chemin absolu complet (avec extension .odt) choisi par l'utilisateur.
 */
export async function writeOdt(
  _app: App,
  ctx:     ExportContext,
  outputAbsPath: string,
  author:  string,
  options: ExportOptions = {
    includeCharacterList: false, characterListOrder: 'appearance', includeSceneCast: false, frenchTypography: false,
  },
): Promise<void> {
  const finalPath = outputAbsPath.replace(/\.odt$/i, '') + '.odt';

  const body    = markdownToOdtBody(ctx.raw, ctx.cast, options);
  const zipData = createZip([
    { name: 'mimetype',              data: mimetype(),              compress: false },
    { name: 'META-INF/manifest.xml', data: manifest(),              compress: true  },
    { name: 'meta.xml',              data: meta(ctx.title, author), compress: true  },
    { name: 'settings.xml',          data: settings(),              compress: true  },
    { name: 'styles.xml',            data: styles(),                compress: true  },
    { name: 'content.xml',           data: content(body),           compress: true  },
  ]);

  // Écriture via Node.js fs — permet de sortir du vault
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const fs   = require('fs')   as typeof import('fs');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const path = require('path') as typeof import('path');

  const dir = path.dirname(finalPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  fs.writeFileSync(finalPath, Buffer.from(zipData));

  new Notice(`✅ Export ODT : ${path.basename(finalPath)}`);
}

const enc = new TextEncoder();
const x   = (s: string) => s
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

// ---- ODT XML files ------------------------------------------------------

function mimetype(): Uint8Array {
  return enc.encode('application/vnd.oasis.opendocument.text');
}

function manifest(): Uint8Array {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/"            manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml"  manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml"   manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml"     manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="settings.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`);
}

function meta(title: string, author: string): Uint8Array {
  const now = new Date().toISOString();
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"
  office:version="1.2">
  <office:meta>
    <dc:title>${x(title)}</dc:title>
    <dc:creator>${x(author)}</dc:creator>
    <meta:creation-date>${now}</meta:creation-date>
    <dc:date>${now}</dc:date>
    <meta:generator>Obsidian Théâtre Writer</meta:generator>
  </office:meta>
</office:document-meta>`);
}

function settings(): Uint8Array {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-settings xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" office:version="1.2">
  <office:settings/>
</office:document-settings>`);
}

function styles(): Uint8Array {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  office:version="1.2">

  <office:styles>

    <!-- Default -->
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:line-height="150%"/>
      <style:text-properties fo:font-size="12pt" fo:font-family="Liberation Serif"/>
    </style:default-style>

    <!-- Titre de la pièce -->
    <style:style style:name="TheatreTitle" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="3cm" fo:margin-bottom="1.5cm"/>
      <style:text-properties fo:font-size="22pt" fo:font-weight="bold"
        fo:text-transform="uppercase" fo:letter-spacing="0.12cm"/>
    </style:style>

    <!-- Acte  (saut de page avant) -->
    <style:style style:name="TheatreAct" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="0cm" fo:margin-bottom="0.8cm"
        fo:break-before="page"/>
      <style:text-properties fo:font-size="16pt" fo:font-weight="bold"
        fo:text-transform="uppercase" fo:letter-spacing="0.08cm"/>
    </style:style>

    <!-- Scène -->
    <style:style style:name="TheatreScene" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="1cm" fo:margin-bottom="0.6cm"/>
      <style:text-properties fo:font-size="13pt" fo:font-style="italic" fo:font-weight="bold"/>
    </style:style>

    <!-- Nom du personnage -->
    <style:style style:name="TheatreCharacter" style:family="paragraph">
      <style:paragraph-properties
        fo:margin-top="0.5cm" fo:margin-bottom="0cm" fo:margin-left="5cm"/>
      <style:text-properties fo:font-size="11pt" fo:font-weight="bold"
        fo:text-transform="uppercase" fo:letter-spacing="0.05cm"/>
    </style:style>

    <!-- Réplique -->
    <style:style style:name="TheatreDialogue" style:family="paragraph">
      <style:paragraph-properties
        fo:margin-top="0cm" fo:margin-bottom="0.3cm"
        fo:margin-left="5cm" fo:margin-right="3cm"/>
      <style:text-properties fo:font-size="12pt"/>
    </style:style>

    <!-- Didascalie -->
    <style:style style:name="TheatreStage" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="0.4cm" fo:margin-bottom="0.4cm"
        fo:margin-left="2cm" fo:margin-right="2cm"/>
      <style:text-properties fo:font-size="10pt" fo:font-style="italic" fo:color="#666666"/>
    </style:style>

    <!-- Texte libre -->
    <style:style style:name="TheatreText" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.2cm"/>
      <style:text-properties fo:font-size="12pt"/>
    </style:style>

    <!-- En-tête de la liste des personnages (DISTRIBUTION / PERSONNAGES) -->
    <style:style style:name="TheatreCharListHeading" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="2cm" fo:margin-bottom="0.8cm"/>
      <style:text-properties fo:font-size="14pt" fo:font-weight="bold"
        fo:text-transform="uppercase" fo:letter-spacing="0.1cm"/>
    </style:style>

    <!-- Entrée de la liste des personnages -->
    <style:style style:name="TheatreCharListItem" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="0.15cm" fo:margin-bottom="0.15cm"/>
      <style:text-properties fo:font-size="12pt" fo:font-style="italic"/>
    </style:style>

    <!-- Personnages présents au début de chaque scène -->
    <style:style style:name="TheatreSceneCast" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="0cm" fo:margin-bottom="0.5cm"/>
      <style:text-properties fo:font-size="10pt" fo:font-style="italic" fo:color="#666666"
        fo:letter-spacing="0.04cm"/>
    </style:style>

    <!-- *italique* dans une réplique : didascalie en ligne -->
    <style:style style:name="TheatreEmphasis" style:family="text">
      <style:text-properties fo:font-style="italic"/>
    </style:style>

    <style:style style:name="TheatreStrong" style:family="text">
      <style:text-properties fo:font-weight="bold"/>
    </style:style>

  </office:styles>

  <!-- Mise en page A4 portrait -->
  <office:automatic-styles>
    <style:page-layout style:name="A4Portrait">
      <style:page-layout-properties
        fo:page-width="21cm" fo:page-height="29.7cm"
        style:print-orientation="portrait"
        fo:margin-top="3cm" fo:margin-bottom="3cm"
        fo:margin-left="3cm" fo:margin-right="3cm"/>
    </style:page-layout>
  </office:automatic-styles>

  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="A4Portrait"/>
  </office:master-styles>

</office:document-styles>`);
}

function para(styleName: string, xml: string): string {
  return `    <text:p text:style-name="${styleName}">${xml}</text:p>\n`;
}

/** Gras et italique Markdown → spans ODT ; `xml` est déjà échappé. */
function inlineMarkdown(xml: string): string {
  return xml
    .replace(/\*\*([^*]+)\*\*/g, '<text:span text:style-name="TheatreStrong">$1</text:span>')
    .replace(/\*([^*]+)\*/g, '<text:span text:style-name="TheatreEmphasis">$1</text:span>');
}

function content(body: string): Uint8Array {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-content
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  office:version="1.2">
  <office:automatic-styles/>
  <office:body>
    <office:text>
${body}    </office:text>
  </office:body>
</office:document-content>`);
}

// ---- Markdown → ODT body ------------------------------------------------

/**
 * Pré-calcule les personnages présents dans chaque scène.
 * Retourne une Map : index du bloc `scene` → personnages (ordre d'apparition, dédupliqués).
 */
function buildSceneCasts(blocks: Block[]): Map<number, string[]> {
  const result    = new Map<number, string[]>();
  let sceneIdx    = -1;
  let sceneChars: string[] = [];
  let seen        = new Set<string>();

  const flush = () => { if (sceneIdx >= 0) result.set(sceneIdx, sceneChars); };

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'scene') {
      flush();
      sceneIdx   = i;
      sceneChars = [];
      seen       = new Set<string>();
    } else if (b.type === 'act') {
      flush();
      sceneIdx = -1;
    } else if (b.type === 'character' && b.character && sceneIdx >= 0 && !seen.has(b.character)) {
      seen.add(b.character);
      sceneChars.push(b.character);
    }
  }
  flush();
  return result;
}

/**
 * Personnages pour la liste d'ouverture. Les rôles muets déclarés dans la distribution
 * y figurent aussi ; la forme du nom est celle des répliques quand elle existe.
 */
function characterList(
  blocks: Block[],
  raw: string,
  cast: CastMember[],
  order: ExportOptions['characterListOrder'],
): string[] {
  const spoken: string[] = [];
  const spokenKeys = new Set<string>();
  for (const b of blocks) {
    if (b.type !== 'character' || !b.character || spokenKeys.has(nameKey(b.character))) continue;
    spokenKeys.add(nameKey(b.character));
    spoken.push(b.character);
  }
  const silent = cast.map(m => m.name).filter(n => !spokenKeys.has(nameKey(n)));

  if (order === 'cast') {
    const formOf       = new Map(spoken.map(n => [nameKey(n), n]));
    const declaredKeys = new Set(cast.map(m => nameKey(m.name)));
    return [
      ...cast.map(m => formOf.get(nameKey(m.name)) ?? m.name),
      ...spoken.filter(n => !declaredKeys.has(nameKey(n))),
    ];
  }
  if (order === 'lines') {
    const counts = countCharacterLines(raw);
    return [...[...spoken].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)), ...silent];
  }
  return [...spoken, ...silent];
}

function markdownToOdtBody(raw: string, cast: CastMember[], options: ExportOptions): string {
  const blocks = parseDocument(raw);
  const typo   = options.frenchTypography ? frenchTypography : (s: string) => s;
  const plain  = (s: string) => x(typo(s));
  const rich   = (s: string) => inlineMarkdown(plain(s));

  const descriptions = new Map(cast.filter(m => m.description).map(m => [nameKey(m.name), m.description]));
  const characters   = options.includeCharacterList
    ? characterList(blocks, raw, cast, options.characterListOrder)
    : [];
  const sceneCasts   = options.includeSceneCast ? buildSceneCasts(blocks) : null;

  let body             = '';
  let charListInserted = false;
  // Lignes de la réplique en cours : une ligne de vers par retour à la ligne, dans un seul paragraphe.
  let dialogue: string[] | null = null;

  const flushDialogue = () => {
    const lines = (dialogue ?? []).filter(Boolean);
    if (lines.length > 0) body += para('TheatreDialogue', lines.map(rich).join('<text:line-break/>'));
    dialogue = null;
  };

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'continuation') {
      (dialogue ??= []).push(b.text);
      continue;
    }
    flushDialogue();

    switch (b.type) {
      case 'title':
        body += para('TheatreTitle', plain(b.text));
        if (characters.length > 0 && !charListInserted) {
          body += para('TheatreCharListHeading', 'Personnages');
          for (const name of characters) {
            const description = descriptions.get(nameKey(name));
            body += para('TheatreCharListItem', plain(description ? `${name}, ${description}` : name));
          }
          charListInserted = true;
        }
        break;
      case 'act':
        body += para('TheatreAct', plain(b.text));
        break;
      case 'scene': {
        body += para('TheatreScene', plain(b.text));
        const present = sceneCasts?.get(i);
        if (present && present.length > 0) body += para('TheatreSceneCast', plain(present.join(', ')));
        break;
      }
      case 'character':
        body += para('TheatreCharacter', plain(b.character ?? ''));
        dialogue = [b.dialogue ?? ''];
        break;
      case 'stage': {
        const text = b.text.trim();
        body += para('TheatreStage', plain(/^\(.*\)$/.test(text) ? text : `(${text})`));
        break;
      }
      case 'text':
        body += para('TheatreText', rich(b.text));
        break;
    }
  }
  flushDialogue();
  return body;
}
