import { PAGE_MM, textWidth, type LayoutOptions } from '../layout';
import { asideIndent } from '../layout-html';
import { pageStyles } from './page-styles';
import { cm, enc } from './xml';

const FONT: Record<LayoutOptions['font'], string> = {
  serif: "'Liberation Serif'",
  sans:  "'Liberation Sans'",
  mono:  "'Liberation Mono'",
};

function nameProps(o: LayoutOptions): string {
  return (o.nameCase === 'caps' ? 'fo:text-transform="uppercase" fo:letter-spacing="0.05cm"' : 'fo:font-variant="small-caps" fo:letter-spacing="0.03cm"')
    + (o.nameBold ? ' fo:font-weight="bold"' : '');
}

/** Styles de paragraphe et de texte : la typographie de la pièce, indépendante de la géométrie de la page. */
function paragraphStyles(o: LayoutOptions): string {
  const scale      = PAGE_MM[o.pageSize][1] / 297;
  const fs         = o.fontSize;
  const tw         = textWidth(o);
  const align      = o.headingAlign === 'center' ? 'center' : 'start';
  const just       = o.justify ? 'fo:text-align="justify"' : '';
  const verseLeft  = o.dialogueIndent + o.paragraphIndent;
  const stageRight = o.stageAlign === 'left' ? 0 : o.stageIndent;
  const stageAlign = o.stageAlign === 'left' ? 'start' : o.stageAlign;
  const nameAlign  = o.namePosition === 'center' ? 'fo:text-align="center"' : '';
  const nameLeft   = o.namePosition === 'indented' ? o.dialogueIndent : 0;
  const lineMm     = fs * 0.3528 * o.lineHeight;
  const gap        = (k: number) => cm(lineMm * k);
  // Numéro de réplique dans la marge de gauche : retrait négatif, puis tabulation jusqu'au nom.
  const hanging    = 'fo:text-indent="-1.1cm"><style:tab-stops><style:tab-stop style:position="0cm"/></style:tab-stops';
  const sceneBreak = o.sceneNewPage ? 'fo:break-before="page"' : '';
  const sceneStyle = (name: string, brk: string) => `
    <style:style style:name="${name}" style:family="paragraph" style:default-outline-level="2">
      <style:paragraph-properties fo:text-align="${align}" fo:margin-top="${gap(1.6)}" fo:margin-bottom="${gap(0.8)}" fo:keep-with-next="always" ${brk}/>
      <style:text-properties fo:font-size="${fs + 1}pt" ${o.headingBold ? 'fo:font-weight="bold"' : ''}
        ${o.headingCaps ? 'fo:text-transform="uppercase" fo:letter-spacing="0.08cm"' : ''}/>
    </style:style>`;

  return `
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:line-height="${Math.round(o.lineHeight * 100)}%" fo:hyphenation-ladder-count="no-limit"/>
      <style:text-properties fo:font-size="${fs}pt" style:font-name="${FONT[o.font]}" fo:font-family="${FONT[o.font]}"
        fo:language="fr" fo:country="FR" fo:hyphenate="${o.justify}"/>
    </style:default-style>

    <style:style style:name="TheatreTitle" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-top="${cm(30 * scale)}" fo:margin-bottom="${cm(15 * scale)}"/>
      <style:text-properties fo:font-size="${Math.round(fs * 18) / 10}pt" fo:font-weight="bold" fo:text-transform="uppercase" fo:letter-spacing="0.12cm"/>
    </style:style>

    <style:style style:name="TheatreAuthor" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-top="0cm" fo:margin-bottom="${cm(15 * scale)}"/>
      <style:text-properties fo:font-size="${Math.round(fs * 12) / 10}pt" fo:font-style="italic"/>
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

    <style:style style:name="TheatreCue" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="${gap(0.9)}" fo:margin-bottom="0cm" fo:margin-left="${cm(o.dialogueIndent)}"
        fo:margin-right="${cm(o.dialogueRightIndent)}" fo:keep-with-next="always"/>
      <style:text-properties fo:font-size="${fs - 1}pt" fo:color="#666666"/>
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

`;
}

export function styles(o: LayoutOptions, hasActs: boolean): Uint8Array {
  const page = pageStyles(o, hasActs);
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  office:version="1.2">

  <office:styles>
${paragraphStyles(o)}  </office:styles>

  <office:automatic-styles>
${page.automatic}  </office:automatic-styles>

  <office:master-styles>
${page.masters}  </office:master-styles>

</office:document-styles>`);
}
