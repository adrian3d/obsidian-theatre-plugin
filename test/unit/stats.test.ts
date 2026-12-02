import { describe, expect, it } from 'vitest';
import { characterStats, countWords, formatDuration, sceneAt, totals } from '../../src/stats';

describe('countWords', () => {
  it.each([
    ['Être ou ne pas être.', 5],
    ['Aujourd\'hui c’est-à-dire', 2],
    ['Va-t’en !', 1],
    ['**HAMLET :** Oui', 2],
    ['Monseigneur *(à part)* hélas.', 2],
    ['*Il sort.*', 0],
    ['un *mot', 2],
    ['En 1789, Louis XVI', 4],
    ['— … ! ?', 0],
    ['', 0],
  ])('compte « %s » pour %i mots', (text, n) => {
    expect(countWords(text)).toBe(n);
  });
});

describe('characterStats', () => {
  it('compte répliques et mots prononcés, suites comprises, sans les didascalies', () => {
    const content = [
      '**HAMLET :** Être ou ne pas être.',
      'C’est là la question.',
      '*Il rit.*',
      'Voilà.',
      '',
      '**OPHÉLIE :** Monseigneur *(à part)* hélas.',
      '',
      '*Il sort.*',
      'Texte libre ici.',
      '**HAMLET :**',
    ].join('\n');

    expect(characterStats(content)).toEqual(new Map([
      ['HAMLET', { replies: 2, words: 10 }],
      ['OPHÉLIE', { replies: 1, words: 2 }],
    ]));
  });

  it('ne compte pas une liste qui suit une réplique', () => {
    expect(characterStats('**HAMLET :** Voici\n- un deux trois')).toEqual(new Map([['HAMLET', { replies: 1, words: 1 }]]));
  });

  it('sépare les variantes de casse d’un même nom', () => {
    expect(characterStats('**Hamlet :** Un\n**HAMLET :** Deux trois')).toEqual(new Map([
      ['Hamlet', { replies: 1, words: 1 }],
      ['HAMLET', { replies: 1, words: 2 }],
    ]));
  });

  it('renvoie une table vide pour un texte sans réplique', () => {
    expect(characterStats('# Hamlet\n\nTexte.')).toEqual(new Map());
  });
});

describe('totals', () => {
  it('additionne répliques et mots de tous les personnages', () => {
    const stats = new Map([['HAMLET', { replies: 3, words: 40 }], ['OPHÉLIE', { replies: 2, words: 7 }]]);

    expect(totals(stats)).toEqual({ replies: 5, words: 47 });
  });

  it('renvoie zéro pour une table vide', () => {
    expect(totals(new Map())).toEqual({ replies: 0, words: 0 });
  });
});

describe('formatDuration', () => {
  it.each([
    [0, 130, '< 1 min'],
    [64, 130, '< 1 min'],
    [65, 130, '1 min'],
    [130 * 59, 130, '59 min'],
    [130 * 60, 130, '1 h 00'],
    [130 * 125, 130, '2 h 05'],
    [90, 0, '1 h 30'],
    [90, -5, '1 h 30'],
  ])('affiche %i mots à %i mots/min comme « %s »', (words, wpm, expected) => {
    expect(formatDuration(words, wpm)).toBe(expected);
  });
});

describe('sceneAt', () => {
  const lines = [
    '# Hamlet',
    '## Acte I',
    '### Scène 1 - Les remparts',
    '**HAMLET :** Un',
    '#### Aparté',
    '### Scène 2 - La salle',
    '**OPHÉLIE :** Deux',
    '## Acte II',
    '**HORATIO :** Trois',
  ];

  it('situe une réplique dans sa scène, du titre jusqu’au titre suivant', () => {
    expect(sceneAt(lines, 3)).toEqual({ title: 'Scène 1 - Les remparts', from: 2, to: 5 });
  });

  it('ne coupe pas la scène sur un titre de niveau 4', () => {
    expect(sceneAt(lines, 4)).toEqual({ title: 'Scène 1 - Les remparts', from: 2, to: 5 });
  });

  it('situe la ligne de titre de scène dans sa propre scène', () => {
    expect(sceneAt(lines, 5)).toEqual({ title: 'Scène 2 - La salle', from: 5, to: 7 });
  });

  it('arrête la scène au titre d’acte suivant', () => {
    expect(sceneAt(lines, 6)).toEqual({ title: 'Scène 2 - La salle', from: 5, to: 7 });
  });

  it('renvoie un passage sans titre après un acte sans scène, jusqu’à la fin', () => {
    expect(sceneAt(lines, 8)).toEqual({ title: null, from: 8, to: 9 });
  });

  it('sur la ligne d’un acte, renvoie un passage sans titre qui englobe la scène suivante', () => {
    // NOTE: comportement actuel discutable : le passage commence après l’acte mais saute le titre « Scène 1 » (to = 5).
    expect(sceneAt(lines, 1)).toEqual({ title: null, from: 2, to: 5 });
  });

  it('sur le titre de la pièce, renvoie un passage sans titre qui commence à l’acte', () => {
    expect(sceneAt(lines, 0)).toEqual({ title: null, from: 1, to: 2 });
  });

  it('ramène une ligne au-delà du texte à la dernière ligne', () => {
    expect(sceneAt(lines, 100)).toEqual({ title: null, from: 8, to: 9 });
  });

  it('commence après le frontmatter quand aucun titre ne précède', () => {
    expect(sceneAt(['---', 'a: 1', '---', '**HAMLET :** Un', 'Deux'], 4)).toEqual({ title: null, from: 3, to: 5 });
  });

  it('renvoie un passage vide pour un texte vide', () => {
    expect(sceneAt([], 0)).toEqual({ title: null, from: 0, to: 0 });
  });
});
