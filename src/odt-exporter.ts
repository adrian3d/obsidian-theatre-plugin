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

import type { App } from 'obsidian';
import { exportDoneNotice } from './export-notice';
import { createZip } from './zip-writer';
import type { ExportContext } from './export-context';
import { buildScript, type ExportOptions } from './script';
import {
  DEFAULT_LAYOUT, PAGE_MM, applyLayout, bands, displayName, openingBand, textWidth, BAND_SEPARATOR,
  type Band, type BandToken, type LaidItem, type LayoutOptions,
} from './layout';
import { asideIndent, footBottom, headTop } from './layout-html';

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
    layout: DEFAULT_LAYOUT,
  },
): Promise<void> {
  const finalPath = outputAbsPath.replace(/\.odt$/i, '') + '.odt';

  const items   = applyLayout(buildScript(ctx.raw, ctx.cast, options), options.layout);
  const body    = laidToOdtBody(items, options.layout);
  const hasActs = items.some(item => item.kind === 'act');
  const zipData = createZip([
    { name: 'mimetype',              data: mimetype(),              compress: false },
    { name: 'META-INF/manifest.xml', data: manifest(),              compress: true  },
    { name: 'meta.xml',              data: meta(ctx.title, author), compress: true  },
    { name: 'settings.xml',          data: settings(),              compress: true  },
    { name: 'styles.xml',            data: styles(options.layout, hasActs), compress: true },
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

  exportDoneNotice('odt', finalPath);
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

const cm = (mm: number) => `${(mm / 10).toFixed(2)}cm`;

const FONT: Record<LayoutOptions['font'], string> = {
  serif: "'Liberation Serif'",
  sans:  "'Liberation Sans'",
  mono:  "'Liberation Mono'",
};

/**
 * L'acte et la scène en cours sont des champs « chapitre » (niveaux 1 et 2 des titres) :
 * LibreOffice les met à jour page par page. Le numéro acte-scène-page n'a pas d'équivalent :
 * l'ODT garde le numéro de page seul.
 */
function bandXml(band: Band): string {
  const token = (t: BandToken) => ({
    title: '<text:span text:style-name="TheatreEmphasis"><text:title/></text:span>',
    act:   '<text:span text:style-name="TheatreEmphasis"><text:chapter text:display="name" text:outline-level="1"/></text:span>',
    scene: '<text:span text:style-name="TheatreEmphasis"><text:chapter text:display="name" text:outline-level="2"/></text:span>',
    page:  '<text:page-number text:select-page="current"/>',
  })[t];
  const slot = (tokens: BandToken[]) => tokens.map(token).join(x(BAND_SEPARATOR));
  return `<text:p text:style-name="TheatreRunning">${slot(band.left)}<text:tab/>${slot(band.center)}<text:tab/>${slot(band.right)}</text:p>`;
}

const isEmpty = (b: Band) => !b.left.length && !b.center.length && !b.right.length;

function master(name: string, layout: string, head: Band, foot: Band): string {
  return `<style:master-page style:name="${name}" style:page-layout-name="${layout}"${name === 'Standard' ? '' : ' style:next-style-name="Standard"'}>`
    + (isEmpty(head) ? '' : `<style:header>${bandXml(head)}</style:header>`)
    + (isEmpty(foot) ? '' : `<style:footer>${bandXml(foot)}</style:footer>`)
    + '</style:master-page>';
}

function nameProps(o: LayoutOptions): string {
  return (o.nameCase === 'caps' ? 'fo:text-transform="uppercase" fo:letter-spacing="0.05cm"' : 'fo:font-variant="small-caps" fo:letter-spacing="0.03cm"')
    + (o.nameBold ? ' fo:font-weight="bold"' : '');
}

function styles(o: LayoutOptions, hasActs: boolean): Uint8Array {
  const [W, H]  = PAGE_MM[o.pageSize];
  const scale   = H / 297;
  const fs      = o.fontSize;
  const tw      = textWidth(o);
  const { head, foot } = bands(o, hasActs);
  const hasHead = !isEmpty(head);
  const hasFoot = !isEmpty(foot);
  const openHead = openingBand(head);
  const openFoot = openingBand(foot);
  const align   = o.headingAlign === 'center' ? 'center' : 'start';
  const just    = o.justify ? 'fo:text-align="justify"' : '';
  const verseLeft  = o.dialogueIndent + o.paragraphIndent;
  const stageRight = o.stageAlign === 'left' ? 0 : o.stageIndent;
  const stageAlign = o.stageAlign === 'left' ? 'start' : o.stageAlign;
  const nameAlign  = o.namePosition === 'center' ? 'fo:text-align="center"' : '';
  const nameLeft   = o.namePosition === 'indented' ? o.dialogueIndent : 0;
  const lineMm     = fs * 0.3528 * o.lineHeight;
  const gap        = (k: number) => cm(lineMm * k);
  // Numéro de réplique dans la marge de gauche : retrait négatif, puis tabulation jusqu'au nom.
  const hanging    = 'fo:text-indent="-1.1cm"><style:tab-stops><style:tab-stop style:position="0cm"/></style:tab-stops';

  // La bande d'en-tête (ou de pied) prend place dans la marge, pour ne pas déplacer le texte.
  const bandProps = (where: 'header' | 'footer', edge: number, margin: number) =>
    `<style:${where}-style><style:header-footer-properties fo:min-height="0cm" `
    + `${where === 'header' ? 'fo:margin-bottom' : 'fo:margin-top'}="${cm(Math.max(1, margin - edge - 4))}"/></style:${where}-style>`;
  const pageLayout = (name: string, withHead: boolean, withFoot: boolean) => {
    const top    = withHead ? headTop(o) : o.marginTop;
    const bottom = withFoot ? footBottom(o) : o.marginBottom;
    const notes  = o.notesColumn > 0
      ? ` fo:margin-right="${cm(o.marginRight + o.notesColumn)}" fo:padding-right="0.5cm" fo:border-right="0.5pt solid #999999"`
      : ` fo:margin-right="${cm(o.marginRight)}"`;
    return `<style:page-layout style:name="${name}">
      <style:page-layout-properties fo:page-width="${cm(W)}" fo:page-height="${cm(H)}" style:print-orientation="portrait"
        fo:margin-top="${cm(top)}" fo:margin-bottom="${cm(bottom)}" fo:margin-left="${cm(o.marginLeft)}"${notes}/>
      ${withHead ? bandProps('header', headTop(o), o.marginTop) : ''}${withFoot ? bandProps('footer', footBottom(o), o.marginBottom) : ''}
    </style:page-layout>`;
  };
  const sceneBreak = o.sceneNewPage ? 'fo:break-before="page"' : '';
  const sceneStyle = (name: string, brk: string) => `
    <style:style style:name="${name}" style:family="paragraph" style:default-outline-level="2">
      <style:paragraph-properties fo:text-align="${align}" fo:margin-top="${gap(1.6)}" fo:margin-bottom="${gap(0.8)}" fo:keep-with-next="always" ${brk}/>
      <style:text-properties fo:font-size="${fs + 1}pt" ${o.headingBold ? 'fo:font-weight="bold"' : ''}
        ${o.headingCaps ? 'fo:text-transform="uppercase" fo:letter-spacing="0.08cm"' : ''}/>
    </style:style>`;

  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  office:version="1.2">

  <office:styles>

    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:line-height="${Math.round(o.lineHeight * 100)}%" fo:hyphenation-ladder-count="no-limit"/>
      <style:text-properties fo:font-size="${fs}pt" style:font-name="${FONT[o.font]}" fo:font-family="${FONT[o.font]}"
        fo:language="fr" fo:country="FR" fo:hyphenate="${o.justify}"/>
    </style:default-style>

    <style:style style:name="TheatreTitle" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-top="${cm(30 * scale)}" fo:margin-bottom="${cm(15 * scale)}"/>
      <style:text-properties fo:font-size="${Math.round(fs * 18) / 10}pt" fo:font-weight="bold" fo:text-transform="uppercase" fo:letter-spacing="0.12cm"/>
    </style:style>

    <style:style style:name="TheatreCharListHeading" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-top="${cm(20 * scale)}" fo:margin-bottom="${cm(8 * scale)}" fo:keep-with-next="always"/>
      <style:text-properties fo:font-size="${fs + 2}pt" fo:font-weight="bold" fo:text-transform="uppercase" fo:letter-spacing="0.1cm"/>
    </style:style>

    <style:style style:name="TheatreCharListItem" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-top="0.15cm" fo:margin-bottom="0.15cm"/>
      <style:text-properties fo:font-style="italic"/>
    </style:style>

    <style:style style:name="TheatreAct" style:family="paragraph" style:default-outline-level="1">
      <style:paragraph-properties fo:text-align="${align}" fo:margin-top="0cm" fo:margin-bottom="${gap(1.2)}" fo:keep-with-next="always"/>
      <style:text-properties fo:font-size="${fs + 4}pt" ${o.headingBold ? 'fo:font-weight="bold"' : ''}
        fo:text-transform="uppercase" fo:letter-spacing="0.08cm"/>
    </style:style>
${sceneStyle('TheatreScene', sceneBreak)}
${sceneStyle('TheatreSceneAfterAct', '')}

    <style:style style:name="TheatreSceneCast" style:family="paragraph">
      <style:paragraph-properties fo:text-align="${align}" fo:margin-bottom="${gap(0.9)}" fo:keep-with-next="always"/>
      <style:text-properties ${o.nameCase === 'small-caps' ? 'fo:font-variant="small-caps" fo:letter-spacing="0.03cm"' : `fo:font-size="${fs - 1}pt" fo:font-style="italic" fo:color="#555555"`}/>
    </style:style>

    <style:style style:name="TheatreCharacter" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="${gap(0.9)}" fo:margin-bottom="0cm" fo:margin-left="${cm(nameLeft)}" ${nameAlign}
        fo:keep-with-next="always"/>
      <style:text-properties ${nameProps(o)}/>
    </style:style>

    <style:style style:name="TheatreCharacterNumbered" style:family="paragraph" style:parent-style-name="TheatreCharacter">
      <style:paragraph-properties ${hanging}></style:paragraph-properties>
    </style:style>

    <style:style style:name="TheatreAside" style:family="paragraph">
      <style:paragraph-properties fo:margin-left="${cm(asideIndent(o))}" fo:keep-with-next="always"/>
      <style:text-properties fo:font-style="italic"/>
    </style:style>

    <style:style style:name="TheatreDialogue" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0cm"
        fo:margin-left="${cm(o.dialogueIndent)}" fo:margin-right="${cm(o.dialogueRightIndent)}"
        fo:text-indent="${cm(o.paragraphIndent)}" ${just} fo:orphans="2" fo:widows="2"/>
    </style:style>

    <style:style style:name="TheatreVerse" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0cm"
        fo:margin-left="${cm(verseLeft)}" fo:margin-right="${cm(o.dialogueRightIndent)}" fo:orphans="2" fo:widows="2">
        <style:tab-stops><style:tab-stop style:position="${cm(tw - verseLeft - o.dialogueRightIndent)}" style:type="right"/></style:tab-stops>
      </style:paragraph-properties>
    </style:style>

    <style:style style:name="TheatreReply" style:family="paragraph" style:parent-style-name="TheatreDialogue">
      <style:paragraph-properties fo:margin-top="${gap(0.6)}"/>
    </style:style>

    <style:style style:name="TheatreReplyNumbered" style:family="paragraph" style:parent-style-name="TheatreReply">
      <style:paragraph-properties ${hanging}></style:paragraph-properties>
    </style:style>

    <style:style style:name="TheatreName" style:family="text">
      <style:text-properties ${nameProps(o)}/>
    </style:style>

    <style:style style:name="TheatreNumber" style:family="text">
      <style:text-properties fo:font-size="8pt" fo:color="#777777" fo:font-weight="normal" fo:font-style="normal"
        fo:text-transform="none" fo:font-variant="normal" fo:letter-spacing="normal"/>
    </style:style>

    <style:style style:name="TheatreStage" style:family="paragraph">
      <style:paragraph-properties fo:text-align="${stageAlign}" fo:margin-top="${gap(0.7)}" fo:margin-bottom="${gap(0.7)}"
        fo:margin-left="${cm(o.stageIndent)}" fo:margin-right="${cm(stageRight)}"/>
      <style:text-properties fo:font-style="italic" ${o.stageSmall ? `fo:font-size="${fs - 2}pt" fo:color="#555555"` : ''}/>
    </style:style>

    <style:style style:name="TheatreText" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="${gap(0.4)}" ${just}/>
    </style:style>

    <!-- *italique* dans une réplique : didascalie en ligne -->
    <style:style style:name="TheatreEmphasis" style:family="text">
      <style:text-properties fo:font-style="italic" fo:font-weight="normal" fo:text-transform="none" fo:font-variant="normal"
        fo:letter-spacing="normal"/>
    </style:style>

    <style:style style:name="TheatreStrong" style:family="text">
      <style:text-properties fo:font-weight="bold"/>
    </style:style>

    <style:style style:name="TheatreRunning" style:family="paragraph">
      <style:paragraph-properties fo:line-height="130%">
        <style:tab-stops>
          <style:tab-stop style:position="${cm(tw / 2)}" style:type="center"/>
          <style:tab-stop style:position="${cm(tw)}" style:type="right"/>
        </style:tab-stops>
      </style:paragraph-properties>
      <style:text-properties fo:font-size="9pt" fo:color="#555555"/>
    </style:style>

  </office:styles>

  <office:automatic-styles>
    ${pageLayout('TheatrePage', hasHead, hasFoot)}
    ${pageLayout('TheatrePageOpening', !isEmpty(openHead), !isEmpty(openFoot))}
    ${pageLayout('TheatrePageFirst', false, false)}
  </office:automatic-styles>

  <office:master-styles>
    ${master('Standard', 'TheatrePage', head, foot)}
    ${master('TheatreOpening', 'TheatrePageOpening', openHead, openFoot)}
    <style:master-page style:name="TheatreFirst" style:page-layout-name="TheatrePageFirst" style:next-style-name="Standard"/>
  </office:master-styles>

</office:document-styles>`);
}

function para(styleName: string, xml: string): string {
  return `    <text:p text:style-name="${styleName}">${xml}</text:p>\n`;
}

/** Actes et scènes en vrais titres : navigation dans LibreOffice et champs « chapitre » des en-têtes. */
function heading(styleName: string, level: number, xml: string): string {
  return `    <text:h text:style-name="${styleName}" text:outline-level="${level}">${xml}</text:h>\n`;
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
  <!-- LibreOffice n'applique une page maîtresse que depuis un style automatique. Changer de page
       maîtresse ouvre une nouvelle page : l'acte n'a pas besoin de saut de page. -->
  <office:automatic-styles>
    <style:style style:name="TheatreTitlePage" style:family="paragraph" style:parent-style-name="TheatreTitle" style:master-page-name="TheatreFirst"/>
    <style:style style:name="TheatreActPage" style:family="paragraph" style:parent-style-name="TheatreAct" style:master-page-name="TheatreOpening"/>
  </office:automatic-styles>
  <office:body>
    <office:text>
${body}    </office:text>
  </office:body>
</office:document-content>`);
}

// ---- Pièce mise en page → ODT ------------------------------------------

const STYLE: Record<Exclude<LaidItem['kind'], 'reply' | 'act' | 'scene' | 'text' | 'stage'>, string> = {
  title:           'TheatreTitlePage',
  charListHeading: 'TheatreCharListHeading',
  charListItem:    'TheatreCharListItem',
  sceneCast:       'TheatreSceneCast',
};

const span = (style: string, xml: string) => `<text:span text:style-name="${style}">${xml}</text:span>`;

function replyXml(item: Extract<LaidItem, { kind: 'reply' }>, o: LayoutOptions): string {
  const lines = item.lines
    .map(l => inlineMarkdown(x(l.text)) + (l.number !== null ? `<text:tab/>${span('TheatreNumber', String(l.number))}` : ''))
    .join('<text:line-break/>');
  const body = item.verse ? 'TheatreVerse' : 'TheatreDialogue';
  if (item.name === null) return item.lines.length ? para(body, lines) : '';

  const hangs  = item.number !== null && o.namePosition !== 'center';
  const number = item.number === null ? ''
    : hangs ? `${span('TheatreNumber', String(item.number))}<text:tab/>` : `${span('TheatreNumber', `${item.number}.`)} `;
  const name   = x(displayName(item.name, o));
  const aside  = item.aside === null ? '' : o.openingAside === 'with-name'
    ? `, ${span('TheatreEmphasis', x(item.aside))}` : '';

  if (o.namePosition === 'inline') {
    const own = item.aside !== null && o.openingAside === 'own-line' ? ` ${span('TheatreEmphasis', `(${x(item.aside)})`)}` : '';
    return para(hangs ? 'TheatreReplyNumbered' : 'TheatreReply', `${number}${span('TheatreName', name + aside)}${own}. — ${lines}`);
  }
  return para(hangs ? 'TheatreCharacterNumbered' : 'TheatreCharacter', number + name + aside)
    + (item.aside !== null && o.openingAside === 'own-line' ? para('TheatreAside', `(${x(item.aside)})`) : '')
    + (item.lines.length ? para(body, lines) : '');
}

function laidToOdtBody(items: LaidItem[], o: LayoutOptions): string {
  return items.map((item, i) => {
    switch (item.kind) {
      case 'reply': return replyXml(item, o);
      case 'text':  return para('TheatreText', inlineMarkdown(x(item.text)));
      case 'stage': return para('TheatreStage', inlineMarkdown(x(item.text)));
      case 'act':   return heading('TheatreActPage', 1, x(item.text));
      case 'scene': return heading(items[i - 1]?.kind === 'act' ? 'TheatreSceneAfterAct' : 'TheatreScene', 2, x(item.text));
      case 'sceneCast': return para(STYLE.sceneCast, x(displayName(item.text, o)));
      default:      return para(STYLE[item.kind], x(item.text));
    }
  }).join('');
}
