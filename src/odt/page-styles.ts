import { PAGE_MM, BAND_SEPARATOR, bands, openingBand, type Band, type BandToken, type LayoutOptions } from '../layout';
import { footBottom, headTop } from '../layout-html';
import { cm, x } from './xml';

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

/** La bande d'en-tête (ou de pied) prend place dans la marge, pour ne pas déplacer le texte. */
function bandProps(where: 'header' | 'footer', edge: number, margin: number): string {
  return `<style:${where}-style><style:header-footer-properties fo:min-height="0cm" `
    + `${where === 'header' ? 'fo:margin-bottom' : 'fo:margin-top'}="${cm(Math.max(1, margin - edge - 4))}"/></style:${where}-style>`;
}

function pageLayout(o: LayoutOptions, name: string, withHead: boolean, withFoot: boolean): string {
  const [W, H] = PAGE_MM[o.pageSize];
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
}

/** Pages courante, d'ouverture d'acte (numéro seul) et de titre (ni en-tête ni pied). */
export function pageStyles(o: LayoutOptions, hasActs: boolean): { automatic: string; masters: string } {
  const { head, foot } = bands(o, hasActs);
  const openHead = openingBand(head);
  const openFoot = openingBand(foot);
  return {
    automatic: `    ${pageLayout(o, 'TheatrePage', !isEmpty(head), !isEmpty(foot))}
    ${pageLayout(o, 'TheatrePageOpening', !isEmpty(openHead), !isEmpty(openFoot))}
    ${pageLayout(o, 'TheatrePageFirst', false, false)}
`,
    masters: `    ${master('Standard', 'TheatrePage', head, foot)}
    ${master('TheatreOpening', 'TheatrePageOpening', openHead, openFoot)}
    <style:master-page style:name="TheatreFirst" style:page-layout-name="TheatrePageFirst" style:next-style-name="Standard"/>
`,
  };
}
