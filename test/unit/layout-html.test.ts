import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUT, applyLayout, type LaidItem, type LayoutOptions, type Place } from '../../src/layout';
import { asideIndent, bandHtml, footBottom, headTop, laidToHtml, layoutCss, previewHtml } from '../../src/layout-html';
import { buildScript } from '../../src/script';
import { NO_EXTRAS, SAMPLE_CAST, SAMPLE_PLAY, presetOptions } from './helpers/sample-play';

const NNBSP = '\u202F';
const layout = (o: Partial<LayoutOptions> = {}): LayoutOptions => ({ ...DEFAULT_LAYOUT, ...o });
const AT: Place = { act: 'Acte I', scene: 'Scène 1', actNo: 1, sceneNo: 1 };
const DATA = 'data-act="Acte I" data-scene="Scène 1" data-act-no="1" data-scene-no="1"';
const reply = (r: Partial<Extract<LaidItem, { kind: 'reply' }>>): LaidItem =>
  ({ kind: 'reply', name: 'HAMLET', aside: null, number: null, verse: false, lines: [], at: AT, ...r });
const line = (text: string, number: number | null = null) => ({ text, number });

const selectors = (css: string) =>
  [...css.matchAll(/(?:^|\})\s*([^{}]+?)\s*\{/g)].flatMap(m => m[1].split(',').map(s => s.trim()));

describe('layoutCss : export PDF (sans portée)', () => {
  it.each([
    ['manuscript', '210mm 297mm', 150],
    ['edition', '148mm 210mm', 112],
    ['us', '215.9mm 279.4mm', 152.4],
    ['prompt-book', '210mm 297mm', 102],
  ])('« %s » : @page de %s et colonne de mise en pages de %s mm', (id, size, width) => {
    const css = layoutCss(presetOptions(id), '');

    expect(css.startsWith(`@page { size: ${size}; margin: 0; }\nhtml, body { margin: 0; padding: 0; }`)).toBe(true);
    expect(css).toContain(`#flow { position: absolute; left: -10000px; width: ${width}mm; }`);
    expect(css).toContain('.page { break-after: page; }');
  });

  it('place le corps de page entre les marges, colonne de notes comprise à droite', () => {
    expect(layoutCss(DEFAULT_LAYOUT, '')).toContain('.page-body { position: absolute; top: 30mm; left: 30mm; right: 30mm; bottom: 25mm; }');
    expect(layoutCss(presetOptions('prompt-book'), '')).toContain('.page-body { position: absolute; top: 22mm; left: 26mm; right: 82mm; bottom: 15mm; }');
    expect(layoutCss(presetOptions('prompt-book'), '')).toContain('right: 15mm; width: 62mm;');
  });

  it('place en-tête et pied 12 mm au-dessus des marges, à 6 mm du bord au minimum', () => {
    expect([headTop(DEFAULT_LAYOUT), footBottom(DEFAULT_LAYOUT)]).toEqual([18, 13]);
    expect([headTop(presetOptions('prompt-book')), footBottom(presetOptions('prompt-book'))]).toEqual([10, 6]);
    expect(layoutCss(DEFAULT_LAYOUT, '')).toContain('.page-head { top: 18mm; }\n.page-foot { bottom: 13mm; }');
  });

  it('arrondit la position de l’en-tête en Lettre US : 25,4 − 12 = 13,4 mm', () => {
    expect(layoutCss(presetOptions('us'), '')).toContain('.page-head { top: 13.4mm; }');
  });

  it('retire les répliques de 50 mm à gauche et 30 mm à droite dans le manuscrit', () => {
    const css = layoutCss(DEFAULT_LAYOUT, '');

    expect(css).toContain('.dialogue, .reply { position: relative; margin-left: 50mm; margin-right: 30mm;\n  text-indent: 0mm;  }');
    expect(css).toContain('.character { position: relative; margin-top: .9em; text-transform: uppercase; letter-spacing: .05em; font-weight: bold;\n  margin-left: 50mm; }');
  });

  it('justifie le texte et centre les noms en petites capitales dans l’édition', () => {
    const css = layoutCss(presetOptions('edition'), '');

    expect(css).toContain('text-indent: 6mm; text-align: justify; hyphens: auto; }');
    expect(css).toContain('.dialogue.verse { text-indent: 0; margin-left: 6mm; text-align: left; }');
    expect(css).toContain('font-variant: small-caps; letter-spacing: .06em; font-weight: normal;\n  text-align: center; }');
    expect(css).toContain('font-family: "Liberation Serif", "Times New Roman", Georgia, serif; font-size: 10.5pt; line-height: 1.38;');
  });

  it('écrit les didascalies plus petites et grisées seulement avec « stageSmall »', () => {
    expect(layoutCss(DEFAULT_LAYOUT, '')).toContain('.stage { font-style: italic; text-align: center; margin: .7em 20mm .7em 20mm;\n  font-size: 10pt; color: #555; }');
    expect(layoutCss(presetOptions('us'), '')).toContain('.stage { font-style: italic; text-align: left; margin: .7em 0mm .7em 63.5mm;\n   }');
  });

  it('choisit la police selon le réglage', () => {
    expect(layoutCss(presetOptions('us'), '')).toContain('"Liberation Mono", "Courier New", Courier, monospace');
    expect(layoutCss(presetOptions('prompt-book'), '')).toContain('font-family: "Liberation Sans", Arial, Helvetica, sans-serif; font-size: 10.5pt;');
  });

  it('retient la feuille complète du manuscrit', () => {
    expect(layoutCss(DEFAULT_LAYOUT, '')).toMatchSnapshot();
  });
});

describe('layoutCss : aperçu (avec portée)', () => {
  const css = layoutCss(presetOptions('edition'), '.theatre-preview-3');

  it('préfixe chaque sélecteur par la portée', () => {
    const all = selectors(css);

    expect(all.length).toBeGreaterThan(30);
    expect(all.filter(s => !s.startsWith('.theatre-preview-3 '))).toEqual([]);
    expect(css).toContain('.theatre-preview-3 p, .theatre-preview-3 h1, .theatre-preview-3 h2, .theatre-preview-3 h3 {');
    expect(css).toContain('.theatre-preview-3 em {');
    expect(css).toContain('.theatre-preview-3 strong {');
    expect(css).toContain('.theatre-preview-3 .page-notes::before {');
  });

  it('n’a ni @page ni colonne de mise en pages', () => {
    expect(css).not.toContain('@page');
    expect(css).not.toContain('#flow');
    expect(css).not.toContain('break-after');
  });

  it('retient la feuille complète de l’aperçu de l’édition', () => {
    expect(css).toMatchSnapshot();
  });
});

describe('asideIndent', () => {
  it('retire la didascalie sur sa ligne de 10 mm de plus que la réplique, ou de 30 % de la largeur sous un nom centré', () => {
    expect(asideIndent(DEFAULT_LAYOUT)).toBe(60);
    expect(asideIndent(presetOptions('submission'))).toBe(10);
    expect(asideIndent(presetOptions('us'))).toBe(46);
    expect(asideIndent(presetOptions('edition'))).toBe(34);
  });
});

describe('laidToHtml', () => {
  it('rend titres, liste des personnages et didascalies avec leur balise et leur classe', () => {
    const items: LaidItem[] = [
      { kind: 'title', text: 'Hamlet', at: AT },
      { kind: 'charListHeading', text: 'Personnages', at: AT },
      { kind: 'charListItem', text: 'HAMLET, prince', at: AT },
      { kind: 'act', text: 'Acte I', at: AT },
      { kind: 'scene', text: 'Scène 1', at: AT },
      { kind: 'stage', text: 'La nuit, *très* noire.', at: AT },
      { kind: 'text', text: 'Un **prologue**.', at: AT },
    ];

    expect(laidToHtml(items, DEFAULT_LAYOUT).split('\n')).toEqual([
      `<h1 class="title" ${DATA}>Hamlet</h1>`,
      `<h2 class="cast-heading" ${DATA}>Personnages</h2>`,
      `<p class="cast-item" ${DATA}>HAMLET, prince</p>`,
      `<h2 class="act" ${DATA}>Acte I</h2>`,
      `<h3 class="scene" ${DATA}>Scène 1</h3>`,
      `<p class="stage" ${DATA}>La nuit, <em>très</em> noire.</p>`,
      `<p class="text" ${DATA}>Un <strong>prologue</strong>.</p>`,
    ]);
  });

  it('rend la réplique d’appel du texte d’un rôle : nom du personnage, puis la fin de sa réplique', () => {
    expect(laidToHtml([{ kind: 'cue', name: 'HAMLET', text: '… voilà la *question*', at: AT }], layout({ nameCase: 'small-caps' })))
      .toBe(`<p class="cue" ${DATA}><span class="name">Hamlet</span>&#160;: … voilà la <em>question</em></p>`);
  });

  it('échappe le HTML du texte et des attributs de place', () => {
    const at: Place = { act: 'Acte "un" & <deux>', scene: '', actNo: 1, sceneNo: 0 };

    expect(laidToHtml([{ kind: 'act', text: 'Tom & <Jerry>', at }], DEFAULT_LAYOUT))
      .toBe('<h2 class="act" data-act="Acte &quot;un&quot; &amp; &lt;deux&gt;" data-scene="" data-act-no="1" data-scene-no="0">Tom &amp; &lt;Jerry&gt;</h2>');
  });

  it('met les personnages présents en petites capitales seulement quand les noms le sont', () => {
    const item: LaidItem = { kind: 'sceneCast', text: 'HAMLET, OPHÉLIE', at: AT };

    expect(laidToHtml([item], DEFAULT_LAYOUT)).toBe(`<p class="scene-cast" ${DATA}>HAMLET, OPHÉLIE</p>`);
    expect(laidToHtml([item], layout({ nameCase: 'small-caps' }))).toBe(`<p class="scene-cast" ${DATA}>Hamlet, Ophélie</p>`);
  });

  it('écrit le nom puis le texte de la réplique, l’italique en <em>', () => {
    const html = laidToHtml([reply({ lines: [line('Qui va là ? *(Il tremble.)*')] })], DEFAULT_LAYOUT);

    expect(html).toBe(`<p class="character" ${DATA}>HAMLET</p>\n<p class="dialogue" ${DATA}>Qui va là ? <em>(Il tremble.)</em></p>`);
  });

  it('joint les vers par <br/> et place les numéros de vers dans un <span class="vno">', () => {
    const html = laidToHtml([reply({ verse: true, lines: [line('Mourir, dormir ;', 5), line('Rien de plus.')] })], DEFAULT_LAYOUT);

    expect(html).toBe(`<p class="character" ${DATA}>HAMLET</p>\n<p class="dialogue verse" ${DATA}>Mourir, dormir ;<span class="vno">5</span><br/>Rien de plus.</p>`);
  });

  it('met le numéro de réplique en tête du nom', () => {
    const html = laidToHtml([reply({ number: 7, lines: [line('Oui.')] })], DEFAULT_LAYOUT);

    expect(html).toBe(`<p class="character" ${DATA}><span class="no">7</span>HAMLET</p>\n<p class="dialogue" ${DATA}>Oui.</p>`);
  });

  it('écrit la didascalie d’ouverture après le nom (« with-name ») ou sur sa ligne (« own-line »)', () => {
    const item = reply({ aside: "s'approchant", lines: [line('Qui va là ?')] });

    expect(laidToHtml([item], layout({ openingAside: 'with-name' })))
      .toBe(`<p class="character" ${DATA}>HAMLET, <em>s'approchant</em></p>\n<p class="dialogue" ${DATA}>Qui va là ?</p>`);
    expect(laidToHtml([item], layout({ openingAside: 'own-line' })))
      .toBe(`<p class="character" ${DATA}>HAMLET</p>\n<p class="aside" ${DATA}>(s'approchant)</p>\n<p class="dialogue" ${DATA}>Qui va là ?</p>`);
  });

  it('écrit en petites capitales le nom d’une réplique', () => {
    expect(laidToHtml([reply({ name: 'LE FOSSOYEUR' })], layout({ nameCase: 'small-caps' }))).toBe(`<p class="character" ${DATA}>Le Fossoyeur</p>`);
  });

  it('écrit nom et texte dans un seul paragraphe quand le nom est en tête de réplique', () => {
    const o = layout({ namePosition: 'inline', openingAside: 'own-line' });
    const html = laidToHtml([reply({ number: 3, aside: 'bas', verse: true, lines: [line('Mourir,'), line('dormir.')] })], o);

    expect(html).toBe(`<p class="reply" ${DATA}><span class="no">3</span><span class="name">HAMLET</span> <em>(bas)</em>. — Mourir,<br/>dormir.</p>`);
  });

  it('écrit la didascalie « with-name » dans le nom en tête de réplique', () => {
    const o = layout({ namePosition: 'inline', openingAside: 'with-name' });

    expect(laidToHtml([reply({ aside: 'bas', lines: [line('Oui.')] })], o))
      .toBe(`<p class="reply" ${DATA}><span class="name">HAMLET, <em>bas</em></span>. — Oui.</p>`);
  });

  it('écrit la suite d’une réplique interrompue comme un simple paragraphe de texte, même en tête de réplique', () => {
    const item = reply({ name: null, lines: [line('Mais je reviendrai.')] });

    expect(laidToHtml([item], DEFAULT_LAYOUT)).toBe(`<p class="dialogue" ${DATA}>Mais je reviendrai.</p>`);
    expect(laidToHtml([item], layout({ namePosition: 'inline' }))).toBe(`<p class="dialogue" ${DATA}>Mais je reviendrai.</p>`);
  });

  it('n’écrit pas de tiret quand une réplique en tête de nom n’a pas de texte', () => {
    expect(laidToHtml([reply({ lines: [] })], layout({ namePosition: 'inline' })))
      .toBe(`<p class="reply" ${DATA}><span class="name">HAMLET</span>.</p>`);
  });

  it('n’écrit que le nom d’une réplique sans texte', () => {
    expect(laidToHtml([reply({ lines: [] })], DEFAULT_LAYOUT)).toBe(`<p class="character" ${DATA}>HAMLET</p>`);
  });

  it('rend la pièce d’exemple avec le modèle « Cahier de régie »', () => {
    const o = presetOptions('prompt-book');
    const html = laidToHtml(applyLayout(buildScript(SAMPLE_PLAY, SAMPLE_CAST, NO_EXTRAS), o), o);

    expect(html).toContain('<span class="no">1</span>HAMLET, <em>s\'approchant</em></p>');
    expect(html).toContain('<p class="stage" data-act="Acte I - La terrasse" data-scene="Scène 2 - Le spectre" data-act-no="1" data-scene-no="2">Entre le SPECTRE.</p>');
    expect(html).toContain('<p class="dialogue" data-act="Acte II - Le cimetière" data-scene="Scène 1 - La fosse" data-act-no="2" data-scene-no="1"><strong>Silence</strong>, monseigneur.</p>');
  });
});

describe('bandHtml', () => {
  const value = (t: string) => ({ title: 'Hamlet & co', act: 'Acte I', scene: 'Scène 1', page: '7' })[t] ?? '';

  it('écrit les trois emplacements séparés par un tiret cadratin', () => {
    expect(bandHtml('page-head', { left: ['title'], center: [], right: ['act', 'scene'] }, value as never))
      .toBe('<div class="page-head"><span class="l">Hamlet &amp; co</span><span class="c"></span><span class="r">Acte I — Scène 1</span></div>');
  });

  it('n’écrit rien quand la bande est vide', () => {
    expect(bandHtml('page-foot', { left: [], center: [], right: [] }, value as never)).toBe('');
  });

  it('saute les valeurs vides', () => {
    const noAct = (t: string) => (t === 'act' ? '' : value(t));

    expect(bandHtml('page-head', { left: [], center: ['act', 'scene'], right: [] }, noAct as never))
      .toBe('<div class="page-head"><span class="l"></span><span class="c">Scène 1</span><span class="r"></span></div>');
  });
});

describe('previewHtml', () => {
  it('rend une page d’exemple prise au milieu de la pièce, sans titre ni acte, avec la CSS à portée', () => {
    const html = previewHtml(DEFAULT_LAYOUT, '.apercu', false);

    expect(html.startsWith('<style>')).toBe(true);
    expect(html).toContain('.apercu .page {');
    expect(html).not.toContain('@page');
    expect(html).not.toContain('class="title"');
    expect(html).not.toContain('class="act"');
    expect(html).toContain('<div class="page"><div class="page-body"><h3 class="scene" data-act="Acte I" data-scene="Scène 2 - Le quai" data-act-no="1" data-scene-no="1">Scène 2 - Le quai</h3>');
    expect(html.endsWith('</div>')).toBe(true);
  });

  it('applique la typographie française au texte d’exemple', () => {
    expect(previewHtml(DEFAULT_LAYOUT, '.apercu', false)).toContain(`Vous attendez le dernier train${NNBSP}? Il ne passe plus depuis l’hiver`);
  });

  it('n’écrit les personnages présents que si on les demande', () => {
    expect(previewHtml(DEFAULT_LAYOUT, '.apercu', false)).not.toContain('scene-cast"');
    expect(previewHtml(DEFAULT_LAYOUT, '.apercu', true)).toContain('>BOB, ALICE</p>');
    expect(previewHtml(presetOptions('edition'), '.apercu', true)).toContain('>Bob, Alice</p>');
  });

  it('« Édition » : vers numérotés à partir du 42e, titre courant, numéro 23 en pied', () => {
    const html = previewHtml(presetOptions('edition'), '.apercu', true);

    expect(html).toContain("Qui garderait la nuit d’un royaume perdu.<span class=\"vno\">45</span></p>");
    expect(html).toContain('<p class="character" data-act="Acte I" data-scene="Scène 2 - Le quai" data-act-no="1" data-scene-no="1">Bob, <em>s’approchant</em></p>');
    expect(html).toContain('<div class="page-head"><span class="l">Les Silences</span><span class="c"></span><span class="r">Acte I — Scène 2 - Le quai</span></div>');
    expect(html).toContain('<div class="page-foot"><span class="l"></span><span class="c">23</span><span class="r"></span></div>');
    expect(html).not.toContain('<div class="page-notes"');
  });

  it('« Cahier de régie » : répliques numérotées à partir de 12 et colonne de notes', () => {
    const html = previewHtml(presetOptions('prompt-book'), '.apercu', false);

    expect([...html.matchAll(/<span class="no">(\d+)<\/span>/g)].map(m => m[1])).toEqual(['12', '13', '14', '15', '16']);
    expect(html).toContain('</div><div class="page-notes"></div><div class="page-head">');
    expect(html).toContain('<div class="page-foot"><span class="l"></span><span class="c"></span><span class="r">23</span></div>');
  });

  it('« Format anglo-saxon » : didascalie sur sa ligne et numéro acte-scène-page en haut à droite', () => {
    const html = previewHtml(presetOptions('us'), '.apercu', false);

    expect(html).toContain('<p class="aside" data-act="Acte I" data-scene="Scène 2 - Le quai" data-act-no="1" data-scene-no="1">(s’approchant)</p>');
    expect(html).toContain('<div class="page-head"><span class="l"></span><span class="c"></span><span class="r">1-2-1.</span></div>');
    expect(html).not.toContain('<div class="page-foot"');
  });

  it('retient l’aperçu complet du manuscrit', () => {
    expect(previewHtml(DEFAULT_LAYOUT, '.apercu', false)).toMatchSnapshot();
  });
});
