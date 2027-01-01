import { describe, expect, it } from 'vitest';
import { RelationMatrixIndex, type MatrixGroup, type MatrixInput } from '../../src/relation-matrix';
import { nameKey } from '../../src/cast';
import { rapportAt, type RapportStep } from '../../src/relations';

const pairKey = (a: string, b: string) => [nameKey(a), nameKey(b)].sort().join('\u0000');
const step = (scene: number, from: string, to: string, nature: string, mutual = false): RapportStep =>
  ({ scene, sceneTitle: `S${scene}`, from, to, mutual, nature, note: '', file: `S${scene}.md`, line: scene, absent: [] });

/** Réimplémentation volontairement littérale de l'algorithme initial, pour comparer les résultats. */
function referenceRelation(input: MatrixInput, upTo: number) {
  const exchanged = new Map<string, number>();
  input.sequences.slice(0, upTo + 1).forEach(sequence => {
    for (let i = 1; i < sequence.length; i++) {
      if (nameKey(sequence[i]) === nameKey(sequence[i - 1])) continue;
      const key = pairKey(sequence[i], sequence[i - 1]);
      exchanged.set(key, (exchanged.get(key) ?? 0) + 1);
    }
  });
  const speaks = (name: string) => input.replies[name] ?? [];
  const shared = (a: string, b: string) =>
    speaks(a).slice(0, upTo + 1).filter((n, i) => n > 0 && (speaks(b)[i] ?? 0) > 0).length;
  return {
    characters: input.characters,
    cells: input.characters.map(a => input.characters.map(b => (a === b ? null : {
      rapport: rapportAt(input.steps, a, b, upTo),
      shared: shared(a, b),
      exchanged: exchanged.get(pairKey(a, b)) ?? 0,
    }))),
  };
}

function referenceGroup(input: MatrixInput, groups: MatrixGroup[], upTo: number) {
  const exchanged = new Map<string, number>();
  input.sequences.slice(0, upTo + 1).forEach(sequence => {
    for (let i = 1; i < sequence.length; i++) {
      if (nameKey(sequence[i]) === nameKey(sequence[i - 1])) continue;
      const key = pairKey(sequence[i], sequence[i - 1]);
      exchanged.set(key, (exchanged.get(key) ?? 0) + 1);
    }
  });
  const scenes = input.sequences.slice(0, upTo + 1).map((_, i) =>
    new Set(Object.entries(input.replies).filter(([, r]) => (r[i] ?? 0) > 0).map(([name]) => nameKey(name))));
  const pairs = (a: string[], b: string[]) => a.flatMap(x => b.filter(y => nameKey(x) !== nameKey(y)).map(y => [x, y] as [string, string]));
  return groups.map(row => groups.map(col => {
    const between = pairs(row.members, col.members);
    const rapports = [...new Set(between.flatMap(([a, b]) => rapportAt(input.steps, a, b, upTo) ?? []))];
    const counts = new Map<string, { nature: string; count: number }>();
    for (const r of rapports) {
      const key = r.nature.toLocaleLowerCase('fr');
      counts.set(key, { nature: counts.get(key)?.nature ?? r.nature, count: (counts.get(key)?.count ?? 0) + 1 });
    }
    const exchangedPairs = new Set(between.map(([a, b]) => pairKey(a, b)));
    return {
      rapports,
      natures: [...counts.values()].sort((a, b) => b.count - a.count),
      shared: scenes.filter(present => between.some(([a, b]) => present.has(nameKey(a)) && present.has(nameKey(b)))).length,
      exchanged: [...exchangedPairs].reduce((n, key) => n + (exchanged.get(key) ?? 0), 0),
    };
  }));
}

const INPUT: MatrixInput = {
  characters: ['A', 'B', 'C', 'a'],
  steps: [
    step(-1, 'A', 'B', 'initial'),
    step(0, 'B', 'A', 'mutuel', true),
    step(1, 'A', 'C', 'amitié'),
    step(1, 'B', 'C', 'lien'),
    step(2, 'C', 'A', 'rejet'),
  ],
  replies: {
    A: [1, 0, 1, 0],
    B: [1, 1, 0, 1],
    C: [0, 1, 1, 0],
    a: [0, 0, 1, 1],
  },
  sequences: [['A', 'B', 'A'], ['B', 'C'], ['C', 'A', 'C'], ['a', 'B']],
};

const GROUPS: MatrixGroup[] = [
  { name: 'Premier', members: ['A', 'B'] },
  { name: 'Second', members: ['C', 'a'] },
];

describe('RelationMatrixIndex', () => {
  it('retrouve l’algorithme historique à tous les moments, pour les personnages et les groupes', () => {
    const index = new RelationMatrixIndex(INPUT);
    for (const upTo of [-1, 0, 1, 2, 4]) {
      expect(index.relation(upTo)).toEqual(referenceRelation(INPUT, upTo));
      expect(index.group(GROUPS, upTo)).toEqual(referenceGroup(INPUT, GROUPS, upTo));
    }
  });

  it('conserve les replis pour les rapports non triés et les moments hors domaine', () => {
    const unsorted: MatrixInput = { ...INPUT, steps: [INPUT.steps[3], INPUT.steps[0], INPUT.steps[2], INPUT.steps[1], INPUT.steps[4]] };
    const index = new RelationMatrixIndex(unsorted);
    for (const upTo of [-2, -1, 0, 1, 2, 4]) {
      expect(index.relation(upTo)).toEqual(referenceRelation(unsorted, upTo));
      expect(index.group(GROUPS, upTo)).toEqual(referenceGroup(unsorted, GROUPS, upTo));
    }
  });
});
