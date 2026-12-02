import {
  PAGE_MM, applyLayout, bands, displayName, notesSpan, textWidth, BAND_SEPARATOR,
  type Band, type BandToken, type LaidItem, type LayoutOptions, type Place,
} from './layout';
import { buildScript } from './script';

const h = (s: string) => s
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const inline = (s: string) => h(s)
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\*([^*]+)\*/g, '<em>$1</em>');

const FONTS: Record<LayoutOptions['font'], string> = {
  serif: '"Liberation Serif", "Times New Roman", Georgia, serif',
  sans:  '"Liberation Sans", Arial, Helvetica, sans-serif',
  mono:  '"Liberation Mono", "Courier New", Courier, monospace',
};

const tenth = (mm: number) => Math.round(mm * 10) / 10;

export const headTop    = (o: LayoutOptions) => tenth(Math.max(6, o.marginTop - 12));
export const footBottom = (o: LayoutOptions) => tenth(Math.max(6, o.marginBottom - 12));

/** Retrait des didascalies « sur leur ligne » sous un nom centré ou à gauche. */
export function asideIndent(o: LayoutOptions): number {
  if (o.namePosition === 'indented') return o.dialogueIndent + 10;
  if (o.namePosition === 'center') return Math.round(textWidth(o) * 0.3);
  return o.dialogueIndent + 10;
}

function nameCss(o: LayoutOptions): string {
  return [
    o.nameCase === 'caps' ? 'text-transform: uppercase; letter-spacing: .05em;' : 'font-variant: small-caps; letter-spacing: .06em;',
    o.nameBold ? 'font-weight: bold;' : 'font-weight: normal;',
  ].join(' ');
}

/**
 * Feuille de style de la mise en page. `scope` préfixe chaque sélecteur : les aperçus de la fenêtre
 * d'export cohabitent dans Obsidian ; l'export PDF passe une portée vide et reçoit aussi `@page`.
 */
export function layoutCss(o: LayoutOptions, scope: string): string {
  const [W, H] = PAGE_MM[o.pageSize];
  const scale  = H / 297;
  const r      = (v: number) => Math.round(v * 100) / 100;
  const fs     = o.fontSize;
  const right  = o.marginRight + notesSpan(o);
  const center = o.headingAlign === 'center' ? 'center' : 'left';
  const stageRight = o.stageAlign === 'left' ? 0 : o.stageIndent;
  const rules = `
.page { position: relative; width: ${W}mm; height: ${H}mm; overflow: hidden; background: #fff; color: #000;
  font-family: ${FONTS[o.font]}; font-size: ${fs}pt; line-height: ${o.lineHeight}; text-align: left; box-sizing: border-box; }
.page-body { position: absolute; top: ${o.marginTop}mm; left: ${o.marginLeft}mm; right: ${right}mm; bottom: ${o.marginBottom}mm; }
.page-body > :first-child { margin-top: 0 !important; }
p, h1, h2, h3 { margin: 0; padding: 0; color: inherit; font-family: inherit; line-height: inherit; font-size: inherit; font-weight: normal; font-style: normal; }
em { font-style: italic; } strong { font-weight: bold; }
.title { text-align: center; font-size: ${r(fs * 1.8)}pt; font-weight: bold; text-transform: uppercase; letter-spacing: .1em; line-height: 1.25; margin: ${r(30 * scale)}mm 0 ${r(15 * scale)}mm; }
.author { text-align: center; font-style: italic; font-size: ${r(fs * 1.2)}pt; margin: -${r(8 * scale)}mm 0 ${r(15 * scale)}mm; }
.cast-heading { text-align: center; font-size: ${fs + 2}pt; font-weight: bold; text-transform: uppercase; letter-spacing: .1em; margin: ${r(20 * scale)}mm 0 ${r(8 * scale)}mm; }
.cast-item { text-align: center; font-style: italic; margin: .15em 0; }
.act { text-align: ${center}; font-size: ${fs + 4}pt; ${o.headingBold ? 'font-weight: bold;' : ''} text-transform: uppercase; letter-spacing: .08em; margin-bottom: 1.2em; }
.scene { text-align: ${center}; font-size: ${fs + 1}pt; ${o.headingBold ? 'font-weight: bold;' : ''}
  ${o.headingCaps ? 'text-transform: uppercase; letter-spacing: .08em;' : ''} margin: 1.6em 0 .8em; }
.scene-cast { text-align: ${center}; margin-bottom: .9em;
  ${o.nameCase === 'small-caps' ? 'font-variant: small-caps; letter-spacing: .05em;' : `font-style: italic; font-size: ${fs - 1}pt; color: #555;`} }
.character { position: relative; margin-top: .9em; ${nameCss(o)}
  ${o.namePosition === 'center' ? 'text-align: center;' : o.namePosition === 'indented' ? `margin-left: ${o.dialogueIndent}mm;` : ''} }
.character em, .reply .name em { font-weight: normal; font-style: italic; text-transform: none; font-variant: normal; letter-spacing: 0; }
.aside { position: relative; margin-left: ${asideIndent(o)}mm; font-style: italic; }
.dialogue, .reply { position: relative; margin-left: ${o.dialogueIndent}mm; margin-right: ${o.dialogueRightIndent}mm;
  text-indent: ${o.paragraphIndent}mm; ${o.justify ? 'text-align: justify; hyphens: auto;' : ''} }
.dialogue.verse { text-indent: 0; margin-left: ${r(o.dialogueIndent + o.paragraphIndent)}mm; text-align: left; }
.reply { margin-top: .6em; }
.reply .name { ${nameCss(o)} }
.cont { text-indent: 0 !important; }
.cue { margin: .9em ${o.dialogueRightIndent}mm 0 ${o.dialogueIndent}mm; font-size: ${fs - 1}pt; color: #666; }
.cue .name { ${nameCss(o)} }
.cue + .character, .cue + .reply { margin-top: .2em; }
.stage { font-style: italic; text-align: ${o.stageAlign}; margin: .7em ${stageRight}mm .7em ${o.stageIndent}mm;
  ${o.stageSmall ? `font-size: ${fs - 2}pt; color: #555;` : ''} }
.stage em { font-style: normal; }
.text { margin-bottom: .4em; ${o.justify ? 'text-align: justify; hyphens: auto;' : ''} }
.no, .vno { position: absolute; font: normal 8pt ${FONTS[o.font]}; color: #777; text-transform: none; font-variant: normal;
  letter-spacing: 0; text-indent: 0; line-height: inherit; }
.no { left: -11mm; width: 9mm; text-align: right; }
.vno { right: -9mm; width: 7mm; text-align: left; }
.page-head, .page-foot { position: absolute; left: ${o.marginLeft}mm; right: ${o.marginRight}mm; display: flex;
  gap: 4mm; font-size: 9pt; line-height: 1.3; color: #555; white-space: nowrap; }
.page-head > span, .page-foot > span { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.page-head > span:empty, .page-foot > span:empty { flex: 0 0 0; }
.page-head > .c, .page-foot > .c { text-align: center; }
.page-head > .r, .page-foot > .r { text-align: right; }
.page-head { top: ${headTop(o)}mm; }
.page-foot { bottom: ${footBottom(o)}mm; }
.page-notes { position: absolute; top: ${o.marginTop}mm; bottom: ${o.marginBottom}mm; right: ${o.marginRight}mm; width: ${o.notesColumn}mm;
  border-left: .3mm solid #999;
  background: linear-gradient(to bottom, transparent 7.3mm, #c8c8c8 7.3mm) 0 0 / 100% 7.6mm repeat-y; }
.page-notes::before { content: "Notes"; display: inline-block; padding: .5mm 3mm; background: #fff;
  font: normal 7pt ${FONTS.sans}; letter-spacing: .1em; text-transform: uppercase; color: #888; }
`;
  const scoped = scope
    ? rules.replace(/(^|\})\s*([^{}@]+)\{/g, (_m, close: string, sel: string) =>
        `${close}\n${sel.split(',').map(x => `${scope} ${x.trim()}`).join(', ')} {`)
    : rules;
  return scope ? scoped : `@page { size: ${W}mm ${H}mm; margin: 0; }
html, body { margin: 0; padding: 0; }
.page { break-after: page; }
.page:last-child { break-after: auto; }
#flow { position: absolute; left: -10000px; width: ${textWidth(o)}mm; }
${rules}`;
}

const placeData = (at: Place) =>
  `data-act="${h(at.act)}" data-scene="${h(at.scene)}" data-act-no="${at.actNo}" data-scene-no="${at.sceneNo}"`;

const TAG: Record<Exclude<LaidItem['kind'], 'reply' | 'text' | 'cue'>, [string, string]> = {
  title:           ['h1', 'title'],
  author:          ['p', 'author'],
  charListHeading: ['h2', 'cast-heading'],
  charListItem:    ['p', 'cast-item'],
  act:             ['h2', 'act'],
  scene:           ['h3', 'scene'],
  sceneCast:       ['p', 'scene-cast'],
  stage:           ['p', 'stage'],
};

function replyHtml(item: Extract<LaidItem, { kind: 'reply' }>, o: LayoutOptions, data: string): string {
  const no    = item.number !== null ? `<span class="no">${item.number}</span>` : '';
  const lines = item.lines.map(l => inline(l.text) + (l.number !== null ? `<span class="vno">${l.number}</span>` : '')).join('<br/>');
  const name  = item.name === null ? '' : h(displayName(item.name, o));
  const withAside = item.aside !== null && o.openingAside === 'with-name' ? `${name}, <em>${h(item.aside)}</em>` : name;

  if (item.name !== null && o.namePosition === 'inline') {
    const own = item.aside !== null && o.openingAside === 'own-line' ? ` <em>(${h(item.aside)})</em>` : '';
    const text = item.lines.length > 0 ? ` — ${lines}` : '';
    return `<p class="reply"${data}>${no}<span class="name">${withAside}</span>${own}.${text}</p>`;
  }
  const parts: string[] = [];
  if (item.name !== null) parts.push(`<p class="character"${data}>${no}${withAside}</p>`);
  if (item.aside !== null && o.openingAside === 'own-line') parts.push(`<p class="aside"${data}>(${h(item.aside)})</p>`);
  if (item.lines.length > 0) parts.push(`<p class="dialogue${item.verse ? ' verse' : ''}"${data}>${lines}</p>`);
  return parts.join('\n');
}

/**
 * Blocs de la pièce ; chacun porte son acte et sa scène (`withPlace`), pour l'en-tête et le pied de sa page.
 * Balisage valable aussi en XHTML, pour l'EPUB : `<br/>`, pas d'entité nommée.
 */
export function laidToHtml(items: LaidItem[], o: LayoutOptions, withPlace = true): string {
  return items.map(item => {
    const data = withPlace ? ` ${placeData(item.at)}` : '';
    switch (item.kind) {
      case 'reply':     return replyHtml(item, o, data);
      case 'text':      return `<p class="text"${data}>${inline(item.text)}</p>`;
      case 'stage':     return `<p class="stage"${data}>${inline(item.text)}</p>`;
      case 'cue':       return `<p class="cue"${data}><span class="name">${h(displayName(item.name, o))}</span>&#160;: ${inline(item.text)}</p>`;
      case 'sceneCast': return `<p class="scene-cast"${data}>${h(o.nameCase === 'small-caps' ? displayName(item.text, o) : item.text)}</p>`;
      default: {
        const [tag, cls] = TAG[item.kind];
        return `<${tag} class="${cls}"${data}>${h(item.text)}</${tag}>`;
      }
    }
  }).join('\n');
}

export function bandHtml(cls: string, band: Band, value: (t: BandToken) => string): string {
  const slot = (tokens: BandToken[]) => tokens.map(value).filter(Boolean).join(BAND_SEPARATOR);
  const [l, c, r] = [slot(band.left), slot(band.center), slot(band.right)];
  if (!l && !c && !r) return '';
  return `<div class="${cls}"><span class="l">${h(l)}</span><span class="c">${h(c)}</span><span class="r">${h(r)}</span></div>`;
}

const SAMPLE = [
  '# Les Silences', '', '## Acte I', '',
  '### Scène 2 - Le quai', '',
  '*La nuit. Un quai de gare désert. ALICE attend, une valise à la main. Entre BOB.*', '',
  '**BOB :** *(s\'approchant)* Vous attendez le dernier train ? Il ne passe plus depuis l\'hiver, vous savez. On a fermé la ligne sans prévenir personne.', '',
  '**ALICE :** Je n\'attends plus rien. *(À part.)* Pas même lui.', '',
  '**BOB :** Le train ne viendra pas, la gare s\'est endormie,',
  'Les rails ont oublié le pas de ceux qui partent ;',
  'Et vous restez debout, comme une sentinelle',
  'Qui garderait la nuit d\'un royaume perdu.', '',
  '*Un temps. Au loin, un sifflet.*', '',
  '**ALICE :** Alors gardons-la ensemble.', '',
  '**BOB :** Ensemble, et sans rien dire. Le dernier train, c\'était peut-être nous.',
].join('\n');

/** Une page d'exemple, au milieu de la pièce, rendue avec la mise en page `o`. */
export function previewHtml(o: LayoutOptions, scope: string, sceneCast: boolean): string {
  const script = buildScript(SAMPLE, [], {
    includeCharacterList: false, characterListOrder: 'appearance', includeSceneCast: sceneCast, frenchTypography: true,
  });
  const items = applyLayout(script, o, { verse: 42, reply: 12 })
    .filter(i => i.kind !== 'title' && i.kind !== 'act');
  const { head, foot } = bands(o, true);
  const value = (t: BandToken) => ({
    title: 'Les Silences',
    act:   'Acte I',
    scene: 'Scène 2 - Le quai',
    page:  o.pageNumberStyle === 'act-scene-page' ? '1-2-1.' : '23',
  })[t];
  return `<style>${layoutCss(o, scope)}</style><div class="page"><div class="page-body">${laidToHtml(items, o)}</div>`
    + (o.notesColumn > 0 ? '<div class="page-notes"></div>' : '')
    + bandHtml('page-head', head, value) + bandHtml('page-foot', foot, value) + '</div>';
}
