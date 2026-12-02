import { nameKey } from './cast';
import { count, plural } from './plural';
import { stripNotes } from './notes';
import { parseDocument } from './parser';
import { rapportAt, type RapportStep } from './relations';

/** Qui parle, dans l'ordre des répliques d'une scène (les notes de l'auteur ne comptent pas). */
export function speakerSequence(content: string): string[] {
  return parseDocument(stripNotes(content)).flatMap(b => (b.type === 'character' && b.character ? [b.character] : []));
}

export interface MatrixInput {
  characters: string[];
  steps:      RapportStep[];
  /** Répliques de chaque personnage, scène par scène. */
  replies:    Record<string, number[]>;
  /** Ordre des répliques de chaque scène. */
  sequences:  string[][];
}

export interface MatrixCell {
  /** Rapport de la ligne envers la colonne, en vigueur au moment choisi. */
  rapport:   RapportStep | null;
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

export interface GroupCell {
  /** Rapports en vigueur d'un membre du groupe de la ligne envers un membre de celui de la colonne. */
  rapports:  RapportStep[];
  /** Leurs natures, de la plus fréquente à la plus rare. */
  natures:   { nature: string; count: number }[];
  /** Scènes où les deux groupes parlent (deux membres différents, pour un groupe face à lui-même). */
  shared:    number;
  /** Répliques où un membre de l'un répond à un membre de l'autre. */
  exchanged: number;
}

/** La matrice des relations entre groupes, au même moment : l'intrigue au niveau des camps. */
export function groupMatrix(input: MatrixInput, groups: { name: string; members: string[] }[], upTo: number): GroupCell[][] {
  const exchanged = exchangesUpTo(input.sequences, upTo);
  const scenes    = input.sequences.slice(0, upTo + 1).map((_, i) =>
    new Set(Object.entries(input.replies).filter(([, r]) => (r[i] ?? 0) > 0).map(([name]) => nameKey(name))));
  const pairs = (a: string[], b: string[]) => a.flatMap(x => b.filter(y => nameKey(x) !== nameKey(y)).map(y => [x, y] as const));

  return groups.map(row => groups.map(col => {
    const between  = pairs(row.members, col.members);
    const rapports = [...new Set(between.flatMap(([a, b]) => rapportAt(input.steps, a, b, upTo) ?? []))];
    const counts   = new Map<string, { nature: string; count: number }>();
    for (const r of rapports) {
      const key = r.nature.toLocaleLowerCase('fr');
      counts.set(key, { nature: counts.get(key)?.nature ?? r.nature, count: (counts.get(key)?.count ?? 0) + 1 });
    }
    const exchangedPairs = new Set(between.map(([a, b]) => pairKey(a, b)));
    return {
      rapports,
      natures:   [...counts.values()].sort((a, b) => b.count - a.count),
      shared:    scenes.filter(present => between.some(([a, b]) => present.has(nameKey(a)) && present.has(nameKey(b)))).length,
      exchanged: [...exchangedPairs].reduce((n, key) => n + (exchanged.get(key) ?? 0), 0),
    };
  }));
}

/** Ce que deux personnages, ou deux groupes, ont partagé : en toutes lettres pour l'infobulle, abrégé dans la case. */
export function sharedText(shared: number, exchanged: number): string {
  return `${plural(shared, 'scène')} ensemble · ${plural(exchanged, 'réplique échangée', 'répliques échangées')}`;
}
export function sharedCounts(shared: number, exchanged: number): string {
  return `${count(shared)} sc. · ${count(exchanged)} répl.`;
}
