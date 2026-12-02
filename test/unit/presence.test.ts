import { describe, expect, it } from 'vitest';
import { buildPresence, splitScenes, type SceneText } from '../../src/presence';

describe('splitScenes', () => {
  it('découpe une pièce en scènes avec leur acte et leur ligne, en ignorant le texte hors scène', () => {
    const content = [
      '---',
      'personnages: [HAMLET]',
      '---',
      '# Hamlet',
      'Préambule ignoré.',
      '## Acte I',
      '### Scène 1',
      '**HAMLET :** Un',
      '',
      '#### Aparté',
      '### Scène 2',
      '**OPHÉLIE :** Deux',
      '## Acte II',
      'Texte hors scène.',
      '### Scène 1 - Retour',
      '  **HAMLET :** Trois',
    ].join('\n');

    expect(splitScenes(content)).toEqual([
      { act: 'Acte I', title: 'Scène 1', line: 6, content: '**HAMLET :** Un\n\n#### Aparté' },
      { act: 'Acte I', title: 'Scène 2', line: 10, content: '**OPHÉLIE :** Deux' },
      { act: 'Acte II', title: 'Scène 1 - Retour', line: 14, content: '  **HAMLET :** Trois' },
    ]);
  });

  it('donne un acte nul aux scènes d’une pièce sans actes', () => {
    expect(splitScenes('# Hamlet\n### Scène 1\nA\n### Scène 2\nB')).toEqual([
      { act: null, title: 'Scène 1', line: 1, content: 'A' },
      { act: null, title: 'Scène 2', line: 3, content: 'B' },
    ]);
  });

  it('garde l’acte précédent après un titre « # »', () => {
    expect(splitScenes('## Acte II\n# Épilogue\n### Scène 1\nFin')).toEqual([
      { act: 'Acte II', title: 'Scène 1', line: 2, content: 'Fin' },
    ]);
  });

  it('renvoie une liste vide sans scène', () => {
    expect(splitScenes('# Hamlet\n## Acte I\n**HAMLET :** Un')).toEqual([]);
    expect(splitScenes('')).toEqual([]);
  });
});

describe('buildPresence', () => {
  const scenes: SceneText[] = [
    {
      act: 'Acte I',
      title: 'Scène 1',
      content: '**HAMLET :** Être ou ne pas être.\n**OPHÉLIE :** Monseigneur.\n**hamlet :** Oui.',
    },
    {
      act: 'Acte I',
      title: 'Scène 2',
      content: '**Hamlet :** Va.\n**HORATIO :** Oui oui.\n**LAERTE :** Non.\n**LAERTE :** Si.',
    },
  ];

  it('met la distribution en tête, rôles muets compris, puis les autres par nombre de répliques', () => {
    expect(buildPresence(scenes, ['HAMLET', 'OPHÉLIE', 'LE SPECTRE'])).toEqual({
      rows: [
        { name: 'HAMLET', replies: [2, 1], words: [6, 1], total: 3 },
        { name: 'OPHÉLIE', replies: [1, 0], words: [1, 0], total: 1 },
        { name: 'LE SPECTRE', replies: [0, 0], words: [0, 0], total: 0 },
        { name: 'LAERTE', replies: [0, 2], words: [0, 2], total: 2 },
        { name: 'HORATIO', replies: [0, 1], words: [0, 2], total: 1 },
      ],
      maxWords: 6,
    });
  });

  it('affiche le nom tel qu’écrit dans la distribution', () => {
    const { rows } = buildPresence(scenes, ['Hamlet']);

    expect(rows[0]).toEqual({ name: 'Hamlet', replies: [2, 1], words: [6, 1], total: 3 });
  });

  it('sans distribution, affiche la première graphie rencontrée et garde l’ordre d’apparition à égalité', () => {
    expect(buildPresence(scenes, []).rows.map(r => [r.name, r.total])).toEqual([
      ['HAMLET', 3],
      ['LAERTE', 2],
      ['OPHÉLIE', 1],
      ['HORATIO', 1],
    ]);
  });

  it('renvoie un tableau vide et zéro mot sans scène ni distribution', () => {
    expect(buildPresence([], [])).toEqual({ rows: [], maxWords: 0 });
  });

  it('renvoie des lignes vides pour la distribution sans scène', () => {
    expect(buildPresence([], ['HAMLET'])).toEqual({
      rows: [{ name: 'HAMLET', replies: [], words: [], total: 0 }],
      maxWords: 0,
    });
  });
});
