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

import { App, Notice } from 'obsidian';
import { createZip } from './zip-writer';
import type { ExportContext } from './export-context';
import { buildScript, type ExportOptions, type ScriptItem } from './script';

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

// ---- Pièce mise en page → ODT ------------------------------------------

const STYLE: Record<Exclude<ScriptItem['kind'], 'dialogue' | 'text'>, string> = {
  title:           'TheatreTitle',
  charListHeading: 'TheatreCharListHeading',
  charListItem:    'TheatreCharListItem',
  act:             'TheatreAct',
  scene:           'TheatreScene',
  sceneCast:       'TheatreSceneCast',
  character:       'TheatreCharacter',
  stage:           'TheatreStage',
};

function markdownToOdtBody(raw: string, cast: ExportContext['cast'], options: ExportOptions): string {
  return buildScript(raw, cast, options).map(item => {
    switch (item.kind) {
      case 'dialogue': return para('TheatreDialogue', item.lines.map(l => inlineMarkdown(x(l))).join('<text:line-break/>'));
      case 'text':     return para('TheatreText', inlineMarkdown(x(item.text)));
      default:         return para(STYLE[item.kind], x(item.text));
    }
  }).join('');
}
