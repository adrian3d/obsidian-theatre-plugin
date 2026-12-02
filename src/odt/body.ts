import { displayName, type LaidItem, type LayoutOptions } from '../layout';
import { x } from './xml';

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

const STYLE: Record<Exclude<LaidItem['kind'], 'reply' | 'act' | 'scene' | 'text' | 'stage' | 'cue'>, string> = {
  title:           'TheatreTitlePage',
  author:          'TheatreAuthor',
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
    const text = item.lines.length ? ` — ${lines}` : '';
    return para(hangs ? 'TheatreReplyNumbered' : 'TheatreReply', `${number}${span('TheatreName', name + aside)}${own}.${text}`);
  }
  return para(hangs ? 'TheatreCharacterNumbered' : 'TheatreCharacter', number + name + aside)
    + (item.aside !== null && o.openingAside === 'own-line' ? para('TheatreAside', `(${x(item.aside)})`) : '')
    + (item.lines.length ? para(body, lines) : '');
}

export function laidToOdtBody(items: LaidItem[], o: LayoutOptions): string {
  return items.map((item, i) => {
    switch (item.kind) {
      case 'reply': return replyXml(item, o);
      case 'text':  return para('TheatreText', inlineMarkdown(x(item.text)));
      case 'stage': return para('TheatreStage', inlineMarkdown(x(item.text)));
      case 'cue':   return para('TheatreCue', `${span('TheatreName', x(displayName(item.name, o)))}\u00a0: ${inlineMarkdown(x(item.text))}`);
      case 'act':   return heading('TheatreActPage', 1, x(item.text));
      case 'scene': return heading(items[i - 1]?.kind === 'act' ? 'TheatreSceneAfterAct' : 'TheatreScene', 2, x(item.text));
      case 'sceneCast': return para(STYLE.sceneCast, x(displayName(item.text, o)));
      default:      return para(STYLE[item.kind], x(item.text));
    }
  }).join('');
}
