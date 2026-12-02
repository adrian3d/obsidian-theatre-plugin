import { describe, expect, it } from 'vitest';
import { characterCard, repliesIn, sceneAtPosition, speakerAt, type CardInput } from '../../src/character-card';
import type { RelationStep } from '../../src/relations';

describe('speakerAt', () => {
  const lines = ['### Scène 1', '', '**HAMLET :** Être,', 'ou ne pas être.', '', '*Il sort.*', '', '### Scène 2', '', '*Seule.*', '**OPHÉLIE :** Hélas.'];

  it('donne la réplique sous le curseur, ou la dernière ouverte dans la scène', () => {
    expect(speakerAt(lines, 2)).toEqual({ name: 'HAMLET', line: 2 });
    expect(speakerAt(lines, 3)).toEqual({ name: 'HAMLET', line: 2 });
    expect(speakerAt(lines, 5)).toEqual({ name: 'HAMLET', line: 2 });
    expect(speakerAt(lines, 10)).toEqual({ name: 'OPHÉLIE', line: 10 });
  });

  it('ne remonte pas au-delà du titre de la scène', () => {
    expect(speakerAt(lines, 9)).toBeNull();
    expect(speakerAt(lines, 0)).toBeNull();
  });
});

describe('repliesIn', () => {
  it('lit chaque réplique avec sa ligne, ses vers et ses didascalies collées', () => {
    const text = '---\nx: 1\n---\n**A :** Un,\ndeux.\n*(Il rit.)*\n\n*Silence.*\n\n**B :**\nTrois.';
    expect(repliesIn(text)).toEqual([
      { name: 'A', line: 3, lines: ['Un,', 'deux.', '*(Il rit.)*'] },
      { name: 'B', line: 9, lines: ['Trois.'] },
    ]);
  });

  it('ignore les répliques mises en commentaire', () => {
    const text = '**A :** oui\n%%\n**B :** brouillon\n%%\n%% **C :** non %%\n**D :** fin';
    expect(repliesIn(text).map(r => r.name)).toEqual(['A', 'D']);
  });
});

const step = (scene: number, from: string, to: string, nature: string, mutual = false): RelationStep =>
  ({ scene, sceneTitle: `S${scene + 1}`, from, to, mutual, nature, note: '', file: 'f.md', line: scene, absent: [] });

const INPUT: CardInput = {
  rows: [
    { name: 'HAMLET', hue: 120, replies: [2, 1, 0], total: 3 },
    { name: 'OPHÉLIE', hue: 300, replies: [1, 0, 1], total: 2 },
  ],
  cast: [{ name: 'HAMLET', description: 'prince de Danemark' }],
  links: [{ from: 'GERTRUDE', to: 'HAMLET', kind: 'enfants' }],
  steps: [
    step(-1, 'HAMLET', 'OPHÉLIE', 'amour'),
    step(0, 'HAMLET', 'HORATIO', 'amitié', true),
    step(1, 'HAMLET', 'OPHÉLIE', 'rejet'),
    step(1, 'OPHÉLIE', 'HAMLET', 'désarroi'),
  ],
  sheets: { HAMLET: { path: 'H/Personnages/HAMLET.md', properties: [{ label: 'Âge', value: '30' }] } },
  scenes: [
    { title: 'I › 1', order: 0, line: null },
    { title: 'I › 2', order: 1, line: null },
    { title: 'II › 1', order: 2, line: null },
  ],
  replies: [
    { name: 'HAMLET', line: 2, lines: ['a'], order: 0 },
    { name: 'OPHÉLIE', line: 4, lines: ['b'], order: 0 },
    { name: 'HAMLET', line: 6, lines: ['c'], order: 0 },
    { name: 'HAMLET', line: 2, lines: ['d'], order: 1 },
    { name: 'HAMLET', line: 5, lines: ['e'], order: 1 },
  ],
};

describe('characterCard', () => {
  it('rassemble ce qu’on sait du personnage : distribution, fiche, présence, liens', () => {
    const card = characterCard(INPUT, 'hamlet', { order: 1, line: 5 });

    expect(card).toMatchObject({
      name: 'HAMLET', hue: 120, description: 'prince de Danemark', sheet: 'H/Personnages/HAMLET.md',
      properties: [{ label: 'Âge', value: '30' }], replies: 3, present: 2, sceneCount: 3, scene: 'I › 2',
      links: [{ kind: 'parents', label: 'Parents', names: ['GERTRUDE'] }],
    });
  });

  it('donne les rapports en vigueur à la scène du curseur, dans les deux sens', () => {
    const rapports = (order: number) => characterCard(INPUT, 'HAMLET', { order, line: 0 }).rapports
      .map(r => [r.partner, r.toward?.nature ?? null, r.from?.nature ?? null]);

    expect(rapports(0)).toEqual([['OPHÉLIE', 'amour', null], ['HORATIO', 'amitié', null]]);
    expect(rapports(1)).toEqual([['OPHÉLIE', 'rejet', 'désarroi'], ['HORATIO', 'amitié', null]]);
  });

  it('rappelle ses trois répliques précédentes, sans celle sous le curseur', () => {
    const card = characterCard(INPUT, 'HAMLET', { order: 1, line: 5 });
    expect(card.recent).toEqual([
      { scene: 'I › 1', lines: ['a'], order: 0, line: 2 },
      { scene: 'I › 1', lines: ['c'], order: 0, line: 6 },
      { scene: 'I › 2', lines: ['d'], order: 1, line: 2 },
    ]);
  });

  it('un personnage inconnu de la pièce : son nom, rien d’autre', () => {
    expect(characterCard(INPUT, 'YORICK', { order: 0, line: 0 })).toMatchObject({
      name: 'YORICK', hue: null, sheet: null, replies: 0, present: 0, rapports: [], recent: [],
    });
  });
});

describe('sceneAtPosition', () => {
  it('pièce en un seul fichier : la dernière scène ouverte avant la ligne', () => {
    const scenes = [{ title: 'S1', order: 0, line: 4 }, { title: 'S2', order: 0, line: 20 }];
    expect([2, 4, 19, 20, 99].map(line => sceneAtPosition(scenes, { order: 0, line }))).toEqual([-1, 0, 0, 1, 1]);
  });
});
