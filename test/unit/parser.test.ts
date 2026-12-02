import { describe, expect, it } from 'vitest';
import {
  ACT_RE,
  CHARACTER_RE,
  LABEL_RE,
  NAME_LABEL_RE,
  SCENE_RE,
  STAGE_RE,
  TITLE_RE,
  classifyLine,
  continuesReplique,
  countCharacterLines,
  extractCharacters,
  frontmatterLineCount,
  parseDocument,
  splitFrontmatter,
} from '../../src/parser';

describe('expressions régulières exportées', () => {
  it('distingue titre, acte et scène selon le nombre de #', () => {
    expect('# Hamlet'.match(TITLE_RE)?.[1]).toBe('Hamlet');
    expect(TITLE_RE.test('## Acte I')).toBe(false);
    expect('## Acte I'.match(ACT_RE)?.[1]).toBe('Acte I');
    expect(ACT_RE.test('### Scène 1')).toBe(false);
    expect('### Scène 1'.match(SCENE_RE)?.[1]).toBe('Scène 1');
    expect(SCENE_RE.test('#### Sous-partie')).toBe(false);
  });

  it('extrait nom et texte de « **HAMLET :** Être » avec CHARACTER_RE', () => {
    const m = '**HAMLET :** Être'.match(CHARACTER_RE);

    expect(m?.[1]).toBe('HAMLET');
    expect(m?.[2]).toBe('Être');
  });

  it('reconnaît une didascalie « *Il sort.* » mais pas un gras « **gras** » avec STAGE_RE', () => {
    expect('*Il sort.*'.match(STAGE_RE)?.[1]).toBe('Il sort.');
    expect(STAGE_RE.test('**gras**')).toBe(false);
  });

  it('capture l’indentation et le nom d’une étiquette avec LABEL_RE', () => {
    const m = '  **OPHÉLIE :** Oui'.match(LABEL_RE);

    expect(m?.[0]).toBe('  **OPHÉLIE :**');
    expect(m?.[1]).toBe('  ');
    expect(m?.[2]).toBe('OPHÉLIE');
  });

  it('lit « HAMLET : » comme un nom suivi de deux-points avec NAME_LABEL_RE', () => {
    expect('HAMLET :'.match(NAME_LABEL_RE)?.[1]).toBe('HAMLET');
    expect(NAME_LABEL_RE.test('HAMLET : Être')).toBe(false);
  });
});

describe('classifyLine', () => {
  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['# Hamlet', 'title'],
    ['## Acte I - Le château', 'act'],
    ['### Scène 1 - Les remparts', 'scene'],
    ['**HAMLET :** Être ou ne pas être.', 'character'],
    ['**HAMLET:**', 'character'],
    ['*Il sort.*', 'stage'],
    ['*(à part)*', 'stage'],
    ['---', 'rule'],
    ['***', 'rule'],
    ['___', 'rule'],
    ['Du texte libre.', 'text'],
    ['**HAMLET** : Être', 'text'],
    ['**gras**', 'text'],
    ['#Hashtag', 'text'],
    ['#### Sous-partie', 'text'],
  ])('classe « %s » hors réplique comme %s', (line, kind) => {
    expect(classifyLine(line, false)).toBe(kind);
  });

  it.each([
    ['Vers suivant de la réplique.', 'continuation'],
    ['#Hashtag', 'continuation'],
    ['**gras** au début', 'continuation'],
    ['*Il rit.*', 'stage'],
    ['**OPHÉLIE :** Monseigneur.', 'character'],
    ['', 'empty'],
    ['---', 'rule'],
  ])('classe « %s » dans une réplique comme %s', (line, kind) => {
    expect(classifyLine(line, true)).toBe(kind);
  });

  it.each([
    '#### Sous-partie',
    '> citation',
    '- puce',
    '* puce',
    '+ puce',
    '1. liste numérotée',
    '2) liste numérotée',
    '| tableau |',
    '%% commentaire %%',
    '<!-- commentaire -->',
    '```',
    '~~~',
  ])('ne prolonge pas une réplique avec la syntaxe de bloc « %s »', line => {
    expect(classifyLine(line, true)).toBe('text');
  });

  it('ignore l’indentation pour classer «    **HAMLET :** Oui »', () => {
    expect(classifyLine('    **HAMLET :** Oui', false)).toBe('character');
  });
});

describe('continuesReplique', () => {
  it.each([
    ['character', false, true],
    ['character', true, true],
    ['continuation', true, true],
    ['stage', true, true],
    ['stage', false, false],
    ['empty', true, false],
    ['text', true, false],
    ['rule', true, false],
    ['scene', true, false],
    ['act', true, false],
    ['title', true, false],
  ] as const)('pour une ligne %s (dans une réplique : %s) renvoie %s', (kind, inReplique, expected) => {
    expect(continuesReplique(kind, inReplique)).toBe(expected);
  });
});

describe('frontmatterLineCount', () => {
  it('compte les lignes du frontmatter, délimiteurs compris', () => {
    expect(frontmatterLineCount(['---', 'personnages:', '  - HAMLET', '---', '# Hamlet'])).toBe(4);
  });

  it('accepte « ... » comme délimiteur de fin', () => {
    expect(frontmatterLineCount(['---', 'titre: x', '...', 'Texte'])).toBe(3);
  });

  it('tolère des espaces autour des délimiteurs', () => {
    expect(frontmatterLineCount(['  ---  ', 'a: 1', ' --- '])).toBe(3);
  });

  it('renvoie 0 sans délimiteur en première ligne', () => {
    expect(frontmatterLineCount(['# Hamlet', '---', 'a: 1', '---'])).toBe(0);
  });

  it('renvoie 0 pour un frontmatter jamais fermé', () => {
    expect(frontmatterLineCount(['---', 'a: 1', 'Texte'])).toBe(0);
  });

  it('renvoie 0 pour un tableau vide', () => {
    expect(frontmatterLineCount([])).toBe(0);
  });
});

describe('splitFrontmatter', () => {
  it('sépare le frontmatter du corps', () => {
    expect(splitFrontmatter('---\npersonnages:\n  - HAMLET\n---\n# Hamlet\n')).toEqual({
      frontmatter: '---\npersonnages:\n  - HAMLET\n---',
      body: '# Hamlet\n',
    });
  });

  it('renvoie un frontmatter vide et tout le texte en corps sans frontmatter', () => {
    expect(splitFrontmatter('# Hamlet\n\nTexte')).toEqual({ frontmatter: '', body: '# Hamlet\n\nTexte' });
  });

  it('renvoie deux chaînes vides pour un texte vide', () => {
    expect(splitFrontmatter('')).toEqual({ frontmatter: '', body: '' });
  });
});

describe('parseDocument', () => {
  it('lit une pièce complète bloc par bloc', () => {
    const content = [
      '---',
      'personnages:',
      '  - HAMLET, prince de Danemark',
      '---',
      '# Hamlet',
      '',
      '## Acte I - Le château',
      '',
      '### Scène 1 - Les remparts',
      '',
      '**HAMLET :** Être ou ne pas être.',
      'C’est là la question.',
      '',
      '*Il sort.*',
      '',
      '---',
      'Texte libre.',
    ].join('\n');

    expect(parseDocument(content)).toEqual([
      { type: 'title', raw: '# Hamlet', text: 'Hamlet' },
      { type: 'empty', raw: '', text: '' },
      { type: 'act', raw: '## Acte I - Le château', text: 'Acte I - Le château' },
      { type: 'empty', raw: '', text: '' },
      { type: 'scene', raw: '### Scène 1 - Les remparts', text: 'Scène 1 - Les remparts' },
      { type: 'empty', raw: '', text: '' },
      {
        type: 'character',
        raw: '**HAMLET :** Être ou ne pas être.',
        text: '**HAMLET :** Être ou ne pas être.',
        character: 'HAMLET',
        dialogue: 'Être ou ne pas être.',
      },
      { type: 'continuation', raw: 'C’est là la question.', text: 'C’est là la question.' },
      { type: 'empty', raw: '', text: '' },
      { type: 'stage', raw: '*Il sort.*', text: 'Il sort.' },
      { type: 'empty', raw: '', text: '' },
      { type: 'rule', raw: '---', text: '' },
      { type: 'text', raw: 'Texte libre.', text: 'Texte libre.' },
    ]);
  });

  it('renvoie un seul bloc vide pour un texte vide', () => {
    expect(parseDocument('')).toEqual([{ type: 'empty', raw: '', text: '' }]);
  });

  it('garde la réplique ouverte après une didascalie collée', () => {
    const types = parseDocument('**HAMLET :** Un\n*Il rit.*\nDeux').map(b => b.type);

    expect(types).toEqual(['character', 'stage', 'continuation']);
  });

  it('ferme la réplique après une ligne vide, même si une didascalie suit', () => {
    const types = parseDocument('**HAMLET :** Un\n\n*Il rit.*\nDeux').map(b => b.type);

    expect(types).toEqual(['character', 'empty', 'stage', 'text']);
  });

  it('garde la didascalie en ligne « *(à part)* » dans le texte de la réplique', () => {
    const [block] = parseDocument('**OPHÉLIE :** Monseigneur *(à part)* hélas.');

    expect(block).toEqual({
      type: 'character',
      raw: '**OPHÉLIE :** Monseigneur *(à part)* hélas.',
      text: '**OPHÉLIE :** Monseigneur *(à part)* hélas.',
      character: 'OPHÉLIE',
      dialogue: 'Monseigneur *(à part)* hélas.',
    });
  });

  it('accepte un nom en minuscules accentuées et sans espace avant les deux-points', () => {
    const [block] = parseDocument('**Ophélie:** Oui.');

    expect(block.character).toBe('Ophélie');
    expect(block.dialogue).toBe('Oui.');
  });

  it('accepte un nom composé de plusieurs mots', () => {
    expect(parseDocument('**LE SPECTRE DU ROI :** Venge-moi.')[0].character).toBe('LE SPECTRE DU ROI');
  });

  it('donne un texte vide à une réplique sans paroles', () => {
    const [block] = parseDocument('**HAMLET :**');

    expect(block.dialogue).toBe('');
  });

  it('garde l’indentation dans raw mais la retire de text', () => {
    const [block] = parseDocument('   Un vers indenté.  ');

    expect(block).toEqual({ type: 'text', raw: '   Un vers indenté.  ', text: 'Un vers indenté.' });
  });

  it('ne lit pas une liste à puces comme la suite d’une réplique', () => {
    const types = parseDocument('**HAMLET :** Voici :\n- un\n- deux').map(b => b.type);

    expect(types).toEqual(['character', 'text', 'text']);
  });

  it('lit un filet « --- » en première ligne suivi d’un autre « --- » comme un frontmatter', () => {
    expect(parseDocument('---\n# Hamlet\n---\nTexte')).toEqual([{ type: 'text', raw: 'Texte', text: 'Texte' }]);
  });

  it('lit un « --- » isolé en première ligne comme un filet', () => {
    expect(parseDocument('---\nTexte')).toEqual([
      { type: 'rule', raw: '---', text: '' },
      { type: 'text', raw: 'Texte', text: 'Texte' },
    ]);
  });
});

describe('extractCharacters', () => {
  it('renvoie les personnages uniques triés', () => {
    const content = '**OPHÉLIE :** a\n**HAMLET :** b\n**OPHÉLIE :** c\n**HORATIO :** d';

    expect(extractCharacters(content)).toEqual(['HAMLET', 'HORATIO', 'OPHÉLIE']);
  });

  it('distingue les variantes de casse', () => {
    expect(extractCharacters('**Hamlet :** a\n**HAMLET :** b')).toEqual(['HAMLET', 'Hamlet']);
  });

  it('trie par code de caractère : un nom en É passe après Z', () => {
    // NOTE: comportement actuel discutable : tri non localisé, « ÉLISE » passe après « ZOÉ ».
    expect(extractCharacters('**ZOÉ :** a\n**ÉLISE :** b\n**ADAM :** c')).toEqual(['ADAM', 'ZOÉ', 'ÉLISE']);
  });

  it('ignore les noms du frontmatter et renvoie une liste vide sans réplique', () => {
    expect(extractCharacters('---\npersonnages:\n  - HAMLET\n---\nTexte.')).toEqual([]);
  });
});

describe('countCharacterLines', () => {
  it('compte les répliques par personnage sans compter les suites', () => {
    const content = '**HAMLET :** Un\nDeux\n\n**OPHÉLIE :** Trois\n**HAMLET :** Quatre';

    expect(countCharacterLines(content)).toEqual(new Map([['HAMLET', 2], ['OPHÉLIE', 1]]));
  });

  it('renvoie une table vide sans réplique', () => {
    expect(countCharacterLines('# Hamlet\n\nTexte')).toEqual(new Map());
  });
});
