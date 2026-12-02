import { describe, expect, it } from 'vitest';
import { relationMatrix, speakerSequence } from '../../src/relation-matrix';
import { canvasColor, relationCanvas } from '../../src/relation-canvas';
import type { RapportStep } from '../../src/relations';

const step = (scene: number, from: string, to: string, nature: string, mutual = false): RapportStep =>
  ({ scene, sceneTitle: `S${scene}`, from, to, mutual, nature, note: '', file: `S${scene}.md`, line: 2, absent: [] });

const INPUT = {
  characters: ['HAMLET', 'OPHÉLIE', 'HORATIO'],
  steps: [step(-1, 'HAMLET', 'OPHÉLIE', 'amour'), step(0, 'HAMLET', 'HORATIO', 'amitié', true), step(1, 'HAMLET', 'OPHÉLIE', 'rejet')],
  replies: { HAMLET: [2, 1, 0], OPHÉLIE: [1, 1, 0], HORATIO: [1, 0, 3] } as Record<string, number[]>,
  sequences: [['HAMLET', 'OPHÉLIE', 'HAMLET', 'HORATIO'], ['OPHÉLIE', 'HAMLET'], ['HORATIO', 'HORATIO']],
};

describe('speakerSequence', () => {
  it('donne l’ordre des répliques d’une scène, sans les notes', () => {
    expect(speakerSequence('**A :** a\n%% **C :** brouillon %%\n**B :** b\n\n*Il sort.*\n\n**A :** c')).toEqual(['A', 'B', 'A']);
  });
});

describe('relationMatrix', () => {
  it('à la fin de la pièce : rapport en vigueur, scènes partagées et répliques échangées', () => {
    const m = relationMatrix(INPUT, 2);

    expect(m.characters).toEqual(['HAMLET', 'OPHÉLIE', 'HORATIO']);
    expect(m.cells[0][1]).toMatchObject({ rapport: { nature: 'rejet' }, shared: 2, exchanged: 3 });
    expect(m.cells[1][0]).toMatchObject({ rapport: null, shared: 2, exchanged: 3 });
    expect(m.cells[0][2]).toMatchObject({ rapport: { nature: 'amitié' }, shared: 1, exchanged: 1 });
    expect(m.cells[2][0]?.rapport?.nature).toBe('amitié');
    expect(m.cells[0][0]).toBeNull();
  });

  it('au lever du rideau, puis à la première scène : seulement ce qui s’est passé jusque-là', () => {
    expect(relationMatrix(INPUT, -1).cells[0][1]).toMatchObject({ rapport: { nature: 'amour' }, shared: 0, exchanged: 0 });
    expect(relationMatrix(INPUT, 0).cells[0][1]).toMatchObject({ rapport: { nature: 'amour' }, shared: 1, exchanged: 2 });
  });
});

describe('relationCanvas', () => {
  it('colore les cartes par groupe ; une carte sans groupe garde la couleur de l’auteur, pas celle d’un groupe quitté', () => {
    expect(canvasColor(0)).toBe('#c63939');
    expect(canvasColor(120)).toBe('#39c639');
    const input = { characters: ['HAMLET', 'OPHÉLIE', 'HORATIO'], steps: [], links: [], sheets: {}, groupHues: { HAMLET: 0 } };
    const previous = { nodes: [
      { id: 'personnage-OPHÉLIE', type: 'text', text: 'OPHÉLIE', x: 0, y: 0, width: 1, height: 1, color: '#c63939' },
      { id: 'personnage-HORATIO', type: 'text', text: 'HORATIO', x: 0, y: 0, width: 1, height: 1, color: '3' },
    ], edges: [] };
    expect(relationCanvas(input, 0, previous).nodes.map(n => n.color)).toEqual(['#c63939', undefined, '3']);
  });

  const sheets = { HAMLET: 'H/Personnages/HAMLET.md', OPHÉLIE: 'H/Personnages/OPHÉLIE.md' } as Record<string, string>;
  const links = [{ from: 'HAMLET', to: 'GERTRUDE', kind: 'parents' }];

  it('place un nœud par personnage (sa fiche, ou son nom), et une flèche par rapport, étiquetée de son évolution', () => {
    const canvas = relationCanvas({ characters: INPUT.characters, steps: INPUT.steps, links, sheets }, 2, null);

    expect(canvas.nodes.map(n => [n.id, n.type, n.file ?? n.text])).toEqual([
      ['personnage-HAMLET', 'file', 'H/Personnages/HAMLET.md'],
      ['personnage-OPHÉLIE', 'file', 'H/Personnages/OPHÉLIE.md'],
      ['personnage-HORATIO', 'text', 'HORATIO'],
      ['personnage-GERTRUDE', 'text', 'GERTRUDE'],
    ]);
    expect(canvas.edges.map(e => [e.fromNode, e.toNode, e.label, e.fromEnd, e.toEnd])).toEqual([
      ['personnage-HAMLET', 'personnage-OPHÉLIE', 'amour → rejet', 'none', 'arrow'],
      ['personnage-HAMLET', 'personnage-HORATIO', 'amitié', 'arrow', 'arrow'],
      ['personnage-HAMLET', 'personnage-GERTRUDE', 'parents', 'none', 'arrow'],
    ]);
    expect(canvas.edges[2].color).toBe('5');
  });

  it('à un moment choisi, ne montre que l’évolution jusque-là', () => {
    const canvas = relationCanvas({ characters: INPUT.characters, steps: INPUT.steps, links: [], sheets }, 0, null);
    expect(canvas.edges.map(e => e.label)).toEqual(['amour', 'amitié']);
  });

  it('garde la place des nœuds que l’auteur a déplacés', () => {
    const previous = { nodes: [{ id: 'personnage-HAMLET', type: 'file', file: 'x', x: 900, y: -40, width: 250, height: 120 }], edges: [] };
    const canvas = relationCanvas({ characters: INPUT.characters, steps: INPUT.steps, links: [], sheets }, 2, previous);
    expect(canvas.nodes[0]).toMatchObject({ x: 900, y: -40, width: 250, height: 120 });
  });

  it('un lien déclaré dans les deux fiches ne donne qu’une flèche', () => {
    const reciprocal = [
      { from: 'HAMLET', to: 'GERTRUDE', kind: 'parents' },
      { from: 'GERTRUDE', to: 'HAMLET', kind: 'enfants' },
      { from: 'HAMLET', to: 'HORATIO', kind: 'fratrie' },
      { from: 'HORATIO', to: 'HAMLET', kind: 'fratrie' },
    ];
    const canvas = relationCanvas({ characters: INPUT.characters, steps: [], links: reciprocal, sheets }, 2, null);
    expect(canvas.edges.map(e => [e.fromNode, e.toNode, e.label])).toEqual([
      ['personnage-HAMLET', 'personnage-GERTRUDE', 'parents'],
      ['personnage-HAMLET', 'personnage-HORATIO', 'fratrie'],
    ]);
  });
});
