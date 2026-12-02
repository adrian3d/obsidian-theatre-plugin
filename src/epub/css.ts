import { textWidth, type LayoutOptions } from '../layout';
import { asideIndent } from '../layout-html';

const FONTS: Record<LayoutOptions['font'], string> = {
  serif: 'Georgia, "Times New Roman", serif',
  sans:  'Helvetica, Arial, sans-serif',
  mono:  '"Courier New", Courier, monospace',
};

/** Les tailles sont relatives : sur une liseuse, c'est le lecteur qui règle la taille du texte. */
const em = (pt: number, o: LayoutOptions) => `${Math.round((pt / o.fontSize) * 100) / 100}em`;

/**
 * Les retraits gardent leur proportion dans la largeur du texte imprimé : l'écran d'une liseuse
 * n'a pas de largeur fixe.
 */
const share = (mm: number, o: LayoutOptions) => `${Math.round((mm / textWidth(o)) * 1000) / 10}%`;

function nameCss(o: LayoutOptions): string {
  return [
    o.nameCase === 'caps' ? 'text-transform: uppercase; letter-spacing: .05em;' : 'font-variant: small-caps; letter-spacing: .06em;',
    o.nameBold ? 'font-weight: bold;' : 'font-weight: normal;',
  ].join(' ');
}

/** Feuille de style de l'EPUB : la mise en page du PDF, sans page fixe, en-tête, pied ni colonne de notes. */
export function epubCss(o: LayoutOptions): string {
  const fs         = o.fontSize;
  const center     = o.headingAlign === 'center' ? 'center' : 'left';
  const justify    = o.justify ? 'text-align: justify; hyphens: auto; -webkit-hyphens: auto;' : '';
  const numbered   = o.numbering !== 'none';
  const stageRight = o.stageAlign === 'left' ? '0' : share(o.stageIndent, o);
  const keep       = 'page-break-after: avoid; break-after: avoid;';
  return `body { font-family: ${FONTS[o.font]}; line-height: ${o.lineHeight}; margin: 0${numbered ? ' 2.5em' : ''}; }
p, h1, h2, h3 { margin: 0; padding: 0; font-size: 1em; font-weight: normal; font-style: normal; }
em { font-style: italic; } strong { font-weight: bold; }
.title { text-align: center; font-size: 1.8em; font-weight: bold; text-transform: uppercase; letter-spacing: .1em; line-height: 1.25; margin: 3em 0 1.5em; }
.author { text-align: center; font-style: italic; font-size: 1.2em; margin: -.5em 0 2em; }
.cast-heading { text-align: center; font-size: ${em(fs + 2, o)}; font-weight: bold; text-transform: uppercase; letter-spacing: .1em; margin: 2em 0 1em; ${keep} }
.cast-item { text-align: center; font-style: italic; margin: .15em 0; }
.act { text-align: ${center}; font-size: ${em(fs + 4, o)}; ${o.headingBold ? 'font-weight: bold;' : ''} text-transform: uppercase; letter-spacing: .08em; margin: 1em 0 1.2em; ${keep} }
.scene { text-align: ${center}; font-size: ${em(fs + 1, o)}; ${o.headingBold ? 'font-weight: bold;' : ''} ${o.headingCaps ? 'text-transform: uppercase; letter-spacing: .08em;' : ''} margin: 1.6em 0 .8em; ${keep} }
.scene-cast { text-align: ${center}; margin-bottom: .9em; ${o.nameCase === 'small-caps' ? 'font-variant: small-caps; letter-spacing: .05em;' : `font-style: italic; font-size: ${em(fs - 1, o)}; color: #555;`} ${keep} }
.character { position: relative; margin-top: .9em; ${nameCss(o)} ${keep}
  ${o.namePosition === 'center' ? 'text-align: center;' : o.namePosition === 'indented' ? `margin-left: ${share(o.dialogueIndent, o)};` : ''} }
.character em, .reply .name em { font-weight: normal; font-style: italic; text-transform: none; font-variant: normal; letter-spacing: 0; }
.aside { position: relative; margin-left: ${share(asideIndent(o), o)}; font-style: italic; ${keep} }
.dialogue, .reply { position: relative; margin-left: ${share(o.dialogueIndent, o)}; margin-right: ${share(o.dialogueRightIndent, o)}; text-indent: ${share(o.paragraphIndent, o)}; ${justify} }
.dialogue.verse { text-indent: 0; margin-left: ${share(o.dialogueIndent + o.paragraphIndent, o)}; text-align: left; }
.reply { margin-top: .6em; }
.reply .name { ${nameCss(o)} }
.cue { margin: .9em ${share(o.dialogueRightIndent, o)} 0 ${share(o.dialogueIndent, o)}; font-size: ${em(fs - 1, o)}; color: #666; ${keep} }
.cue .name { ${nameCss(o)} }
.cue + .character, .cue + .reply { margin-top: .2em; }
.stage { font-style: italic; text-align: ${o.stageAlign}; margin: .7em ${stageRight} .7em ${share(o.stageIndent, o)}; ${o.stageSmall ? `font-size: ${em(fs - 2, o)}; color: #555;` : ''} }
.stage em { font-style: normal; }
.text { margin-bottom: .4em; ${justify} }
.no, .vno { position: absolute; width: 2em; font-size: .7em; font-style: normal; font-weight: normal; color: #777;
  text-transform: none; font-variant: normal; letter-spacing: 0; text-indent: 0; }
.no { left: -3em; text-align: right; }
.vno { right: -3em; text-align: left; }
nav ol { list-style: none; padding-left: 1.2em; }
`;
}
