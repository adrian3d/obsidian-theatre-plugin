import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYOUT, LAYOUT_PRESETS, PAGE_MM, applyLayout, bands, displayName, hasSavedName, isBuiltinName, normalizeLayout,
  notesSpan, openingBand, presetOf, removeLayout, saveLayout, savedPresets, stageText, textWidth,
  type LaidItem, type LayoutOptions, type SavedLayout,
} from '../../src/layout';
import { buildScript, type ScriptItem } from '../../src/script';
import { NO_EXTRAS, SAMPLE_CAST, SAMPLE_PLAY, presetOptions } from './helpers/sample-play';

type Reply = Extract<LaidItem, { kind: 'reply' }>;

const layout = (o: Partial<LayoutOptions> = {}): LayoutOptions => ({ ...DEFAULT_LAYOUT, ...o });
const sampleScript = () => buildScript(SAMPLE_PLAY, SAMPLE_CAST, NO_EXTRAS);
const replies = (items: LaidItem[]) => items.filter((i): i is Reply => i.kind === 'reply');

describe('modèles de mise en page fournis', () => {
  it('propose cinq modèles dans cet ordre', () => {
    expect(LAYOUT_PRESETS.map(p => [p.id, p.label, p.subtitle, p.sceneCast])).toEqual([
      ['manuscript', 'Manuscrit de travail', 'A4', false],
      ['edition', 'Édition', 'Livre · A5', true],
      ['submission', 'Tapuscrit de soumission', 'Comités de lecture · A4', false],
      ['us', 'Format anglo-saxon', 'Stage play · Lettre US', false],
      ['prompt-book', 'Cahier de régie', 'Répétitions · A4', false],
    ]);
  });

  it('a le manuscrit comme mise en page par défaut', () => {
    expect(DEFAULT_LAYOUT).toBe(presetOptions('manuscript'));
    expect(DEFAULT_LAYOUT).toEqual({
      pageSize: 'A4', marginTop: 30, marginBottom: 25, marginLeft: 30, marginRight: 30,
      font: 'serif', fontSize: 12, lineHeight: 1.5, justify: false, paragraphIndent: 0,
      headingAlign: 'center', headingCaps: false, headingBold: true, sceneNewPage: false,
      namePosition: 'indented', nameCase: 'caps', nameBold: true, dialogueIndent: 50, dialogueRightIndent: 30,
      openingAside: 'keep', stageAlign: 'center', stageIndent: 20, stageParens: true, stageSmall: true,
      numbering: 'none', notesColumn: 0,
      runningHeads: 'header', runningTitle: false, pageNumber: 'bottom-center', pageNumberStyle: 'page',
    });
  });

  it.each([
    ['manuscript', 'A4', 'serif', 'indented', 'caps', 'keep', 'none', 0, 'header', 'bottom-center', 'page'],
    ['edition', 'A5', 'serif', 'center', 'small-caps', 'with-name', 'verses', 0, 'header', 'bottom-center', 'page'],
    ['submission', 'A4', 'serif', 'left', 'caps', 'with-name', 'none', 0, 'header', 'bottom-center', 'page'],
    ['us', 'Letter', 'mono', 'center', 'caps', 'own-line', 'none', 0, 'none', 'top-right', 'act-scene-page'],
    ['prompt-book', 'A4', 'sans', 'left', 'caps', 'with-name', 'replies', 62, 'header', 'bottom-right', 'page'],
  ])('« %s » : page %s, police %s, nom %s en %s, didascalie d’ouverture %s, numérotation %s', (
    id, pageSize, font, namePosition, nameCase, openingAside, numbering, notesColumn, runningHeads, pageNumber, pageNumberStyle,
  ) => {
    expect(presetOptions(id)).toMatchObject({
      pageSize, font, namePosition, nameCase, openingAside, numbering, notesColumn, runningHeads, pageNumber, pageNumberStyle,
    });
  });

  it('donne à chaque modèle tous les réglages de la mise en page', () => {
    const keys = Object.keys(DEFAULT_LAYOUT).sort();

    for (const p of LAYOUT_PRESETS) expect(Object.keys(p.options).sort()).toEqual(keys);
  });
});

describe('normalizeLayout', () => {
  it('complète des réglages anciens par les valeurs par défaut', () => {
    expect(normalizeLayout({ pageSize: 'A5', numbering: 'verses' })).toEqual({ ...DEFAULT_LAYOUT, pageSize: 'A5', numbering: 'verses' });
  });

  it('rend la mise en page par défaut pour null ou undefined', () => {
    expect(normalizeLayout(null)).toEqual(DEFAULT_LAYOUT);
    expect(normalizeLayout(undefined)).toEqual(DEFAULT_LAYOUT);
    expect(normalizeLayout(null)).not.toBe(DEFAULT_LAYOUT);
  });
});

describe('presetOf', () => {
  it.each(LAYOUT_PRESETS.map(p => p.id))('reconnaît le modèle « %s » à partir d’une copie de ses réglages', id => {
    expect(presetOf({ ...presetOptions(id) })?.id).toBe(id);
  });

  it('ne reconnaît aucun modèle dès qu’un réglage diffère (mise en page « personnalisée »)', () => {
    expect(presetOf(layout({ fontSize: 13 }))).toBeUndefined();
  });

  it('cherche aussi parmi les modèles de l’utilisateur', () => {
    const mine = savedPresets([{ name: 'Gros caractères', sceneCast: false, options: { fontSize: 14 } }]);

    expect(presetOf(layout({ fontSize: 14 }), [...LAYOUT_PRESETS, ...mine])?.id).toBe('saved:Gros caractères');
  });
});

describe('modèles de l’utilisateur', () => {
  const saved: SavedLayout[] = [
    { name: 'Lecture publique', sceneCast: true, options: { pageSize: 'Letter', fontSize: 14 } },
    { name: 'Répétition', sceneCast: false, options: {} },
  ];

  it('changes en cartes : identifiant « saved: », sous-titre avec le format, réglages complétés', () => {
    expect(savedPresets(saved)).toEqual([
      {
        id: 'saved:Lecture publique', label: 'Lecture publique', subtitle: 'Mon modèle · Lettre US',
        description: 'Modèle enregistré.', sceneCast: true, options: { ...DEFAULT_LAYOUT, pageSize: 'Letter', fontSize: 14 }, saved: true,
      },
      {
        id: 'saved:Répétition', label: 'Répétition', subtitle: 'Mon modèle · A4',
        description: 'Modèle enregistré.', sceneCast: false, options: DEFAULT_LAYOUT, saved: true,
      },
    ]);
    expect(savedPresets(null)).toEqual([]);
    expect(savedPresets(undefined)).toEqual([]);
  });

  it('réserve les noms des modèles fournis, sans tenir compte de la casse ni des espaces', () => {
    expect(isBuiltinName('  manuscrit DE travail ')).toBe(true);
    expect(isBuiltinName('édition')).toBe(true);
    expect(isBuiltinName('Manuscrit')).toBe(false);
  });

  it('repère un nom déjà pris sans tenir compte de la casse', () => {
    expect(hasSavedName(saved, 'RÉPÉTITION')).toBe(true);
    expect(hasSavedName(saved, 'Répétitions')).toBe(false);
  });

  it('ajoute un nouveau modèle à la fin', () => {
    const entry: SavedLayout = { name: 'Poche', sceneCast: false, options: { pageSize: 'A5' } };

    expect(saveLayout(saved, entry)).toEqual([...saved, entry]);
  });

  it('remplace sur place un modèle du même nom et garde la graphie d’origine', () => {
    const next = saveLayout(saved, { name: 'lecture PUBLIQUE ', sceneCast: false, options: { fontSize: 16 } });

    expect(next).toEqual([
      { name: 'Lecture publique', sceneCast: false, options: { fontSize: 16 } },
      saved[1],
    ]);
    expect(saved[0].options).toEqual({ pageSize: 'Letter', fontSize: 14 });
  });

  it('supprime un modèle sans tenir compte de la casse', () => {
    expect(removeLayout(saved, 'répétition')).toEqual([saved[0]]);
    expect(removeLayout(saved, 'Inconnu')).toEqual(saved);
  });
});

describe('largeur du texte', () => {
  it.each([
    ['manuscript', 150, 0],
    ['edition', 112, 0],
    ['submission', 160, 0],
    ['us', 152.4, 0],
    ['prompt-book', 102, 67],
  ])('« %s » : %s mm de texte, %s mm pour la colonne de notes', (id, width, notes) => {
    expect(textWidth(presetOptions(id))).toBeCloseTo(width, 6);
    expect(notesSpan(presetOptions(id))).toBe(notes);
  });

  it('retranche la colonne de notes plus 5 mm de filet et de blanc', () => {
    expect(notesSpan(layout({ notesColumn: 40 }))).toBe(45);
    expect(textWidth(layout({ notesColumn: 40 }))).toBe(210 - 30 - 30 - 45);
  });

  it('connaît les formats A4, A5 et Lettre US en millimètres', () => {
    expect(PAGE_MM).toEqual({ A4: [210, 297], A5: [148, 210], Letter: [215.9, 279.4] });
  });
});

describe('displayName', () => {
  it('laisse le nom tel quel en capitales', () => {
    expect(displayName('LE FOSSOYEUR', layout({ nameCase: 'caps' }))).toBe('LE FOSSOYEUR');
  });

  it('met une majuscule à chaque mot, après espace, trait d’union ou apostrophe, en petites capitales', () => {
    const o = layout({ nameCase: 'small-caps' });

    expect(displayName('LE FOSSOYEUR', o)).toBe('Le Fossoyeur');
    expect(displayName('OPHÉLIE', o)).toBe('Ophélie');
    expect(displayName('JEAN-PAUL', o)).toBe('Jean-Paul');
    expect(displayName("D'ARTAGNAN", o)).toBe("D'Artagnan");
    expect(displayName('D’ÉON', o)).toBe('D’Éon');
    expect(displayName('HAMLET, POLONIUS', o)).toBe('Hamlet, Polonius');
  });
});

describe('stageText', () => {
  const withParens = layout({ stageParens: true });
  const without    = layout({ stageParens: false });

  it('ajoute des parenthèses quand le réglage le demande', () => {
    expect(stageText('Elle sort.', withParens)).toBe('(Elle sort.)');
    expect(stageText('  Elle sort.  ', withParens)).toBe('(Elle sort.)');
  });

  it('ne double pas les parenthèses déjà écrites', () => {
    expect(stageText('(À part.)', withParens)).toBe('(À part.)');
  });

  it('retire les parenthèses écrites quand le réglage les refuse', () => {
    expect(stageText('(À part.)', without)).toBe('À part.');
    expect(stageText('Elle sort.', without)).toBe('Elle sort.');
  });

  it('traite deux groupes entre parenthèses comme un seul', () => {
    // NOTE: comportement actuel discutable : « (Il sort) puis (revient) » perd sa première ouvrante et sa dernière fermante.
    expect(stageText('(Il sort) puis (revient)', without)).toBe('Il sort) puis (revient');
  });
});

describe('applyLayout : répliques', () => {
  it('réunit nom et texte en une réplique et garde les autres blocs avec leur texte', () => {
    const items = applyLayout(sampleScript(), DEFAULT_LAYOUT);

    expect(items.map(i => i.kind)).toEqual([
      'title', 'act', 'scene', 'stage', 'reply', 'reply', 'reply', 'reply',
      'scene', 'stage', 'reply', 'reply', 'stage', 'reply',
      'act', 'scene', 'reply', 'reply',
    ]);
    expect(replies(items)[0]).toMatchObject({
      name: 'HAMLET', aside: null, number: null, verse: false,
      lines: [{ text: "*(s'approchant)* Qui va là ? Répondez-moi.", number: null }],
    });
  });

  it('marque en vers toute réplique de plusieurs lignes', () => {
    const r = replies(applyLayout(sampleScript(), DEFAULT_LAYOUT));

    expect(r.map(x => [x.name, x.verse, x.lines.length])).toEqual([
      ['HAMLET', false, 1], ['POLONIUS', true, 2], ['HAMLET', true, 7], ['OPHÉLIE', false, 1],
      ['HAMLET', false, 1], ['OPHÉLIE', true, 2], [null, false, 1],
      ['HAMLET', false, 1], ['POLONIUS', false, 1],
    ]);
  });

  it('donne un nom null à la suite d’une réplique interrompue par une didascalie', () => {
    const items = applyLayout(sampleScript(), DEFAULT_LAYOUT);
    const i = items.findIndex(x => x.kind === 'stage' && x.text === '(Elle sort.)');

    expect(items[i + 1]).toMatchObject({ kind: 'reply', name: null, aside: null, number: null, lines: [{ text: 'Mais je reviendrai.', number: null }] });
  });

  it('fait une réplique sans texte pour un nom seul', () => {
    const script: ScriptItem[] = [{ kind: 'character', text: 'HAMLET' }, { kind: 'stage', text: 'Il se tait.' }];

    expect(applyLayout(script, DEFAULT_LAYOUT)[0]).toMatchObject({ kind: 'reply', name: 'HAMLET', aside: null, verse: false, lines: [] });
  });

  it('met les didascalies en forme selon le réglage des parenthèses', () => {
    const stages = (o: LayoutOptions) => applyLayout(sampleScript(), o).filter(i => i.kind === 'stage').map(i => 'text' in i ? i.text : '');

    expect(stages(DEFAULT_LAYOUT)).toEqual(['(La nuit. Une terrasse devant le château.)', '(Entre le SPECTRE.)', '(Elle sort.)']);
    expect(stages(presetOptions('edition'))).toEqual(['La nuit. Une terrasse devant le château.', 'Entre le SPECTRE.', 'Elle sort.']);
  });
});

describe('applyLayout : didascalie d’ouverture', () => {
  it.each([
    ['keep', null, "*(s'approchant)* Qui va là ? Répondez-moi."],
    ['with-name', "s'approchant", 'Qui va là ? Répondez-moi.'],
    ['own-line', "s'approchant", 'Qui va là ? Répondez-moi.'],
  ] as const)('« %s » : aside %s, texte « %s »', (openingAside, aside, text) => {
    const first = replies(applyLayout(sampleScript(), layout({ openingAside })))[0];

    expect(first.aside).toBe(aside);
    expect(first.lines).toEqual([{ text, number: null }]);
  });

  it('n’isole pas une didascalie placée au milieu de la réplique', () => {
    const ophelie = replies(applyLayout(sampleScript(), layout({ openingAside: 'with-name' })))[3];

    expect(ophelie.aside).toBeNull();
    expect(ophelie.lines[0].text).toBe('Monseigneur, *(à part)* comme il est pâle ! Vous sentez-vous bien ?');
  });

  it('n’isole que la didascalie de la première ligne, pas celle d’un vers suivant', () => {
    const polonius = replies(applyLayout(sampleScript(), layout({ openingAside: 'with-name' })))[1];

    expect(polonius.aside).toBeNull();
    expect(polonius.lines.map(l => l.text)).toEqual(["Monseigneur, c'est moi.", '*(À part.)* Il ne me reconnaît pas.']);
  });

  it('supprime la première ligne réduite à la didascalie, et la réplique n’est plus en vers', () => {
    const script: ScriptItem[] = [
      { kind: 'character', text: 'HAMLET' },
      { kind: 'dialogue', lines: ['*(rêveur)*', 'Mourir, dormir.'] },
    ];

    expect(applyLayout(script, layout({ openingAside: 'own-line' }))[0]).toMatchObject({
      name: 'HAMLET', aside: 'rêveur', verse: false, lines: [{ text: 'Mourir, dormir.', number: null }],
    });
  });

  it('laisse une réplique sans texte quand elle n’a que la didascalie', () => {
    const script: ScriptItem[] = [{ kind: 'character', text: 'HAMLET' }, { kind: 'dialogue', lines: ['*( il sort )*'] }];

    expect(applyLayout(script, layout({ openingAside: 'with-name' }))[0]).toMatchObject({ aside: 'il sort', lines: [] });
  });

  it('ne cherche pas de didascalie d’ouverture dans la suite d’une réplique interrompue', () => {
    const script: ScriptItem[] = [{ kind: 'stage', text: 'Un temps.' }, { kind: 'dialogue', lines: ['*(reprenant)* Donc.'] }];

    expect(applyLayout(script, layout({ openingAside: 'with-name' }))[1]).toMatchObject({
      name: null, aside: null, lines: [{ text: '*(reprenant)* Donc.', number: null }],
    });
  });
});

describe('applyLayout : numérotation', () => {
  it('numérote un vers sur cinq, en continu sur toute la pièce', () => {
    const r = replies(applyLayout(sampleScript(), layout({ numbering: 'verses' })));

    expect(r[2].lines.map(l => l.number)).toEqual([null, null, 5, null, null, null, null]);
    expect(r[2].lines[2].text).toBe('Les coups et les flèches de la fortune outrageante,');
    expect(r[5].lines.map(l => l.number)).toEqual([10, null]);
    expect(r[5].lines[0].text).toBe("Je n'ai rien vu.");
  });

  it('ne compte pas comme vers les répliques d’une seule ligne', () => {
    const r = replies(applyLayout(sampleScript(), layout({ numbering: 'verses' })));

    expect(r.filter(x => !x.verse).flatMap(x => x.lines.map(l => l.number))).toEqual([null, null, null, null, null, null]);
  });

  it('ne numérote aucun vers avec « none » ou « replies »', () => {
    for (const numbering of ['none', 'replies'] as const) {
      const r = replies(applyLayout(sampleScript(), layout({ numbering })));
      expect(r.flatMap(x => x.lines.map(l => l.number)).every(n => n === null)).toBe(true);
    }
  });

  it('numérote les répliques nommées, pas la suite d’une réplique interrompue', () => {
    const r = replies(applyLayout(sampleScript(), layout({ numbering: 'replies' })));

    expect(r.map(x => x.number)).toEqual([1, 2, 3, 4, 5, 6, null, 7, 8]);
  });

  it('ne numérote aucune réplique avec « verses »', () => {
    const r = replies(applyLayout(sampleScript(), layout({ numbering: 'verses' })));

    expect(r.every(x => x.number === null)).toBe(true);
  });

  it('reprend la numérotation au point donné pour un aperçu pris en cours de pièce', () => {
    const versed = replies(applyLayout(sampleScript(), layout({ numbering: 'verses' }), { verse: 42, reply: 1 }));
    const numbered = replies(applyLayout(sampleScript(), layout({ numbering: 'replies' }), { verse: 1, reply: 12 }));

    expect(versed[1].lines.map(l => l.number)).toEqual([null, null]);
    expect(versed[2].lines.map(l => l.number)).toEqual([null, 45, null, null, null, null, 50]);
    expect(numbered.map(x => x.number)).toEqual([12, 13, 14, 15, 16, 17, null, 18, 19]);
  });
});

describe('applyLayout : acte et scène de chaque bloc', () => {
  it('situe chaque bloc et recommence le compte des scènes à chaque acte', () => {
    const items = applyLayout(sampleScript(), DEFAULT_LAYOUT);

    expect(items.map(i => [i.kind, i.at.actNo, i.at.sceneNo])).toEqual([
      ['title', 0, 0],
      ['act', 1, 0], ['scene', 1, 1], ['stage', 1, 1], ['reply', 1, 1], ['reply', 1, 1], ['reply', 1, 1], ['reply', 1, 1],
      ['scene', 1, 2], ['stage', 1, 2], ['reply', 1, 2], ['reply', 1, 2], ['stage', 1, 2], ['reply', 1, 2],
      ['act', 2, 0], ['scene', 2, 1], ['reply', 2, 1], ['reply', 2, 1],
    ]);
  });

  it('garde les noms de l’acte et de la scène, vidés au changement d’acte', () => {
    const items = applyLayout(sampleScript(), DEFAULT_LAYOUT);

    expect(items[0].at).toEqual({ act: '', scene: '', actNo: 0, sceneNo: 0 });
    expect(items[1].at).toEqual({ act: 'Acte I - La terrasse', scene: '', actNo: 1, sceneNo: 0 });
    expect(items[13].at).toEqual({ act: 'Acte I - La terrasse', scene: 'Scène 2 - Le spectre', actNo: 1, sceneNo: 2 });
    expect(items[14].at).toEqual({ act: 'Acte II - Le cimetière', scene: '', actNo: 2, sceneNo: 0 });
    expect(items[17].at).toEqual({ act: 'Acte II - Le cimetière', scene: 'Scène 1 - La fosse', actNo: 2, sceneNo: 1 });
  });

  it('compte les scènes d’une pièce sans actes à partir de l’acte 0', () => {
    const items = applyLayout(buildScript('### Scène 1\n\n*A.*\n\n### Scène 2\n\n*B.*', [], NO_EXTRAS), DEFAULT_LAYOUT);

    expect(items.map(i => [i.at.actNo, i.at.sceneNo])).toEqual([[0, 1], [0, 1], [0, 2], [0, 2]]);
  });
});

describe('applyLayout : différences entre les modèles fournis', () => {
  it.each([
    ['manuscript', null, [null, null, null, null, null, null, null, null, null], []],
    ['edition', "s'approchant", [null, null, null, null, null, null, null, null, null], [5, 10]],
    ['submission', "s'approchant", [null, null, null, null, null, null, null, null, null], []],
    ['us', "s'approchant", [null, null, null, null, null, null, null, null, null], []],
    ['prompt-book', "s'approchant", [1, 2, 3, 4, 5, 6, null, 7, 8], []],
  ])('« %s » : didascalie d’ouverture %s, numéros de réplique %j, vers numérotés %j', (id, aside, replyNumbers, verseNumbers) => {
    const o = presetOptions(id);
    const items = applyLayout(sampleScript(), o);
    const r = replies(items);

    expect(r[0].aside).toBe(aside);
    expect(r.map(x => x.number)).toEqual(replyNumbers);
    expect(r.flatMap(x => x.lines.map(l => l.number)).filter(n => n !== null)).toEqual(verseNumbers);
    expect(items.filter(i => i.kind === 'stage').map(i => ('text' in i ? i.text : ''))[1])
      .toBe(o.stageParens ? '(Entre le SPECTRE.)' : 'Entre le SPECTRE.');
  });
});

describe('bands : en-tête et pied de page', () => {
  const empty = { left: [], center: [], right: [] };

  it.each([
    ['manuscript', { left: [], center: ['act', 'scene'], right: [] }, { left: [], center: ['page'], right: [] }],
    ['edition', { left: ['title'], center: [], right: ['act', 'scene'] }, { left: [], center: ['page'], right: [] }],
    ['submission', { left: ['title'], center: [], right: ['act', 'scene'] }, { left: [], center: ['page'], right: [] }],
    ['us', { left: [], center: [], right: ['page'] }, empty],
    ['prompt-book', { left: ['title'], center: [], right: ['act', 'scene'] }, { left: [], center: [], right: ['page'] }],
  ])('« %s » avec actes', (id, head, foot) => {
    expect(bands(presetOptions(id), true)).toEqual({ head, foot });
  });

  it('n’écrit que la scène quand la pièce n’a pas d’actes', () => {
    expect(bands(DEFAULT_LAYOUT, false).head).toEqual({ left: [], center: ['scene'], right: [] });
  });

  it('met le titre courant et la scène dans le pied, et pousse le numéro centré à droite quand le centre est pris', () => {
    const o = layout({ runningHeads: 'footer', runningTitle: false, pageNumber: 'bottom-center' });

    expect(bands(o, true)).toEqual({ head: empty, foot: { left: [], center: ['act', 'scene'], right: ['page'] } });
  });

  it('ajoute le numéro à la suite quand le centre et la droite sont pris', () => {
    const o = layout({ runningHeads: 'header', runningTitle: false, pageNumber: 'top-right' });
    const both = layout({ runningHeads: 'footer', runningTitle: true, pageNumber: 'bottom-right' });

    expect(bands(o, true).head).toEqual({ left: [], center: ['act', 'scene'], right: ['page'] });
    expect(bands(both, true).foot).toEqual({ left: ['title'], center: [], right: ['act', 'scene', 'page'] });
  });

  it('n’écrit rien sans titre courant ni numéro de page', () => {
    expect(bands(layout({ runningHeads: 'none', pageNumber: 'none' }), true)).toEqual({ head: empty, foot: empty });
  });

  it('ne garde que le numéro de page sur la page qui ouvre un acte', () => {
    expect(openingBand({ left: ['title'], center: [], right: ['act', 'scene', 'page'] })).toEqual({ left: [], center: [], right: ['page'] });
    expect(openingBand({ left: [], center: ['act', 'scene'], right: [] })).toEqual(empty);
  });
});
