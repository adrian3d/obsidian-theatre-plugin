import { nameKey } from './cast';
import { stripNotes } from './notes';
import { parseDocument } from './parser';
import { rapportAt, type RelationStep } from './relations';

/** Qui parle, dans l'ordre des répliques d'une scène (les notes de l'auteur ne comptent pas). */
export function speakerSequence(content: string): string[] {
  return parseDocument(stripNotes(content)).flatMap(b => (b.type === 'character' && b.character ? [b.character] : []));
}

export interface MatrixInput {
  characters: string[];
  steps:      RelationStep[];
  /** Répliques de chaque personnage, scène par scène. */
  replies:    Record<string, number[]>;
  /** Ordre des répliques de chaque scène. */
  sequences:  string[][];
}

export interface MatrixCell {
  /** Rapport de la ligne envers la colonne, en vigueur au moment choisi. */
  rapport:   RelationStep | null;
  /** Scènes où les deux parlent, jusqu'au moment choisi. */
  shared:    number;
  /** Répliques où l'un répond à l'autre, jusqu'au moment choisi. */
  exchanged: number;
}

const pairKey = (a: string, b: string) => [nameKey(a), nameKey(b)].sort().join('\u0000');

/** Répliques échangées par paire, scène par scène : B répond à A quand sa réplique suit celle de A. */
function exchangesUpTo(sequences: string[][], upTo: number): Map<string, number> {
  const counts = new Map<string, number>();
  sequences.slice(0, upTo + 1).forEach(sequence => {
    for (let i = 1; i < sequence.length; i++) {
      if (nameKey(sequence[i]) === nameKey(sequence[i - 1])) continue;
      const key = pairKey(sequence[i], sequence[i - 1]);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  });
  return counts;
}

/** La matrice des relations à la scène `upTo` (-1 : au lever du rideau). */
export function relationMatrix(input: MatrixInput, upTo: number): { characters: string[]; cells: (MatrixCell | null)[][] } {
  const exchanged = exchangesUpTo(input.sequences, upTo);
  const speaks = (name: string) => input.replies[name] ?? [];
  const shared = (a: string, b: string) =>
    speaks(a).slice(0, upTo + 1).filter((n, i) => n > 0 && (speaks(b)[i] ?? 0) > 0).length;
  const cells = input.characters.map(a => input.characters.map(b => (a === b ? null : {
    rapport:   rapportAt(input.steps, a, b, upTo),
    shared:    shared(a, b),
    exchanged: exchanged.get(pairKey(a, b)) ?? 0,
  })));
  return { characters: input.characters, cells };
}
