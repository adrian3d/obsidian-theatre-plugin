import { describe, expect, it } from 'vitest';
import { diffLines, toBlocks, type DiffLine } from '../../src/diff';

const same = (text: string, oldNo: number, newNo: number): DiffLine => ({ type: 'same', text, oldNo, newNo });
const del = (text: string, oldNo: number): DiffLine => ({ type: 'del', text, oldNo, newNo: null });
const add = (text: string, newNo: number): DiffLine => ({ type: 'add', text, oldNo: null, newNo });

describe('diffLines', () => {
  it('marque toutes les lignes inchangées pour deux textes identiques', () => {
    expect(diffLines(['A', 'B'], ['A', 'B'])).toEqual([same('A', 1, 1), same('B', 2, 2)]);
  });

  it('renvoie une liste vide pour deux textes vides', () => {
    expect(diffLines([], [])).toEqual([]);
  });

  it('marque tout en ajout depuis un texte vide', () => {
    expect(diffLines([], ['A', 'B'])).toEqual([add('A', 1), add('B', 2)]);
  });

  it('marque tout en suppression vers un texte vide', () => {
    expect(diffLines(['A', 'B'], [])).toEqual([del('A', 1), del('B', 2)]);
  });

  it('montre une ligne remplacée comme une suppression suivie d’un ajout', () => {
    expect(diffLines(['A', 'B', 'C'], ['A', 'X', 'C'])).toEqual([
      same('A', 1, 1), del('B', 2), add('X', 2), same('C', 3, 3),
    ]);
  });

  it('numérote les lignes de l’ancien et du nouveau texte après une insertion', () => {
    expect(diffLines(['A', 'C'], ['A', 'B', 'C'])).toEqual([same('A', 1, 1), add('B', 2), same('C', 2, 3)]);
  });

  it('aligne les lignes communes au milieu de modifications', () => {
    expect(diffLines(['A', 'B', 'C', 'D'], ['A', 'C', 'D', 'E'])).toEqual([
      same('A', 1, 1), del('B', 2), same('C', 3, 2), same('D', 4, 3), add('E', 4),
    ]);
  });

  it('gère les lignes répétées', () => {
    expect(diffLines(['x', 'x', 'y'], ['x', 'y', 'x', 'y'])).toEqual([
      same('x', 1, 1), add('y', 2), same('x', 2, 3), same('y', 3, 4),
    ]);
  });

  it('au-delà de 4000 modifications, supprime tout l’ancien texte puis ajoute tout le nouveau', () => {
    const a = Array.from({ length: 2001 }, (_, i) => `ancien ${i}`);
    const b = Array.from({ length: 2001 }, (_, i) => `nouveau ${i}`);

    const out = diffLines(['titre', ...a, 'fin'], ['titre', ...b, 'fin']);

    expect(out).toHaveLength(4004);
    expect(out[0]).toEqual(same('titre', 1, 1));
    expect(out.slice(1, 2002)).toEqual(a.map((text, i) => del(text, i + 2)));
    expect(out.slice(2002, 4003)).toEqual(b.map((text, i) => add(text, i + 2)));
    expect(out[4003]).toEqual(same('fin', 2003, 2003));
  });
});

describe('toBlocks', () => {
  const lines = (changed: number[], n: number): DiffLine[] =>
    Array.from({ length: n }, (_, i) => changed.includes(i) ? add(`L${i}`, i + 1) : same(`L${i}`, i + 1, i + 1));

  it('garde trois lignes de contexte autour d’une modification et résume le reste', () => {
    const all = lines([5], 10);

    expect(toBlocks(all)).toEqual([
      { kind: 'skip', count: 2 },
      { kind: 'lines', lines: all.slice(2, 9) },
      { kind: 'skip', count: 1 },
    ]);
  });

  it('fusionne deux modifications proches en un seul bloc', () => {
    const all = lines([2, 8], 12);

    expect(toBlocks(all)).toEqual([{ kind: 'lines', lines: all.slice(0, 12) }]);
  });

  it('sépare deux modifications éloignées par un saut', () => {
    const all = lines([0, 10], 11);

    expect(toBlocks(all)).toEqual([
      { kind: 'lines', lines: all.slice(0, 4) },
      { kind: 'skip', count: 3 },
      { kind: 'lines', lines: all.slice(7, 11) },
    ]);
  });

  it('accepte un contexte de zéro ligne', () => {
    const all = lines([1], 4);

    expect(toBlocks(all, 0)).toEqual([
      { kind: 'skip', count: 1 },
      { kind: 'lines', lines: [all[1]] },
      { kind: 'skip', count: 2 },
    ]);
  });

  it('résume en un seul saut un texte sans modification', () => {
    expect(toBlocks(lines([], 5))).toEqual([{ kind: 'skip', count: 5 }]);
  });

  it('renvoie une liste vide sans ligne', () => {
    expect(toBlocks([])).toEqual([]);
  });
});
