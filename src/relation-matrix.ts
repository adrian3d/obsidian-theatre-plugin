import { nameKey } from './cast';
import { count, plural } from './plural';
import { stripNotes } from './notes';
import { parseDocument } from './parser';
import { rapportAt, type RapportStep } from './relations';
import type { Block } from './types';

/** Qui parle, dans l'ordre des répliques d'une scène (les notes de l'auteur ne comptent pas). */
export function speakerSequence(content: string): string[] {
  return speakerSequenceFromBlocks(parseDocument(stripNotes(content)));
}

/** Variante pour les requêtes qui partagent déjà les blocs d'une scène. */
export function speakerSequenceFromBlocks(blocks: Block[]): string[] {
  return blocks.flatMap(b => (b.type === 'character' && b.character ? [b.character] : []));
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

export interface MatrixGroup {
  name: string;
  members: string[];
}

export interface GroupCell {
  /** Rapports en vigueur d'un membre du groupe de la ligne envers un membre de celui du colonne. */
  rapports:  RapportStep[];
  /** Leurs natures, de la plus fréquente à la plus rare. */
  natures:   { nature: string; count: number }[];
  /** Scènes où les deux groupes parlent (deux membres différents, pour un groupe face à lui-même). */
  shared:    number;
  /** Répliques où un membre de l'un répond à l'autre. */
  exchanged: number;
}

const pairKeyFromNormalized = (a: string, b: string) => a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
const pairKey = (a: string, b: string) => pairKeyFromNormalized(nameKey(a), nameKey(b));
const directionKey = (a: string, b: string) => `${a}\u0000${b}`;
const exactPairKey = (a: string, b: string) => JSON.stringify([a, b].sort());

interface TimedValue {
  scene: number;
  value: number;
}

interface TimedStep {
  step: RapportStep;
  order: number;
}

interface GroupPairIndex {
  between: [string, string][];
  betweenKeys: [string, string][];
  shared: TimedValue[];
}

interface GroupIndex {
  pairs: GroupPairIndex[][];
}

function valueAt(events: TimedValue[] | undefined, upTo: number): number {
  if (!events?.length) return 0;
  let low = 0, high = events.length - 1, found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (events[middle].scene <= upTo) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found < 0 ? 0 : events[found].value;
}

function stepAt(events: TimedStep[] | undefined, upTo: number): TimedStep | null {
  if (!events?.length) return null;
  let low = 0, high = events.length - 1, found: TimedStep | null = null;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (events[middle].step.scene <= upTo) {
      found = events[middle];
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
}

function addValue(events: Map<string, TimedValue[]>, key: string, scene: number, value: number): void {
  const list = events.get(key) ?? [];
  list.push({ scene, value });
  events.set(key, list);
}

function addStep(events: Map<string, TimedStep[]>, key: string, value: TimedStep): void {
  const list = events.get(key) ?? [];
  list.push(value);
  events.set(key, list);
}

/** Ancien calcul, conservé pour les valeurs hors du domaine du curseur (-1 ou plus). */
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

function relationMatrixLegacy(input: MatrixInput, upTo: number): { characters: string[]; cells: (MatrixCell | null)[][] } {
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

function groupPairs(a: string[], b: string[]): [string, string][] {
  return a.flatMap(x => b.filter(y => nameKey(x) !== nameKey(y)).map(y => [x, y] as [string, string]));
}

function groupMatrixLegacy(input: MatrixInput, groups: MatrixGroup[], upTo: number): GroupCell[][] {
  const exchanged = exchangesUpTo(input.sequences, upTo);
  const scenes = input.sequences.slice(0, upTo + 1).map((_, i) =>
    new Set(Object.entries(input.replies).filter(([, r]) => (r[i] ?? 0) > 0).map(([name]) => nameKey(name))));

  return groups.map(row => groups.map(col => {
    const between = groupPairs(row.members, col.members);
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

/**
 * Indice immutable d'une pièce : les événements sont construits une fois, puis chaque moment
 * ne fait que des recherches binaires et des lectures de compteurs cumulés.
 */
export class RelationMatrixIndex {
  private readonly characterKeys: string[];
  private readonly replyEntries: [string, number[]][];
  private readonly sortedSteps: boolean;
  private readonly reports = new Map<string, TimedStep[]>();
  private readonly mutualReports = new Map<string, TimedStep[]>();
  private readonly shared = new Map<string, TimedValue[]>();
  private readonly exchanged = new Map<string, TimedValue[]>();
  private readonly groupIndexes = new WeakMap<MatrixGroup[], GroupIndex>();
  private presenceCache: Set<string>[] | null = null;

  constructor(private readonly input: MatrixInput) {
    this.characterKeys = input.characters.map(nameKey);
    this.replyEntries = Object.entries(input.replies);
    this.sortedSteps = input.steps.every((step, i) => i === 0 || step.scene >= input.steps[i - 1].scene);
    if (this.sortedSteps) this.indexReports();
    this.indexShared();
    this.indexExchanged();
  }

  relation(upTo: number): { characters: string[]; cells: (MatrixCell | null)[][] } {
    if (upTo < -1) return relationMatrixLegacy(this.input, upTo);
    return {
      characters: this.input.characters,
      cells: this.input.characters.map((a, i) => this.input.characters.map((b, j) => {
        if (a === b) return null;
        return {
          rapport: this.rapport(a, b, this.characterKeys[i], this.characterKeys[j], upTo),
          shared: valueAt(this.shared.get(exactPairKey(a, b)), upTo),
          exchanged: valueAt(this.exchanged.get(pairKeyFromNormalized(this.characterKeys[i], this.characterKeys[j])), upTo),
        };
      })),
    };
  }

  group(groups: MatrixGroup[], upTo: number): GroupCell[][] {
    if (upTo < -1) return groupMatrixLegacy(this.input, groups, upTo);
    const index = this.groupIndex(groups);
    return groups.map((_, i) => groups.map((__, j) => {
      const pair = index.pairs[i][j];
      const rapports = [...new Set(pair.between.flatMap(([a, b], k) => {
        const step = this.rapport(a, b, pair.betweenKeys[k][0], pair.betweenKeys[k][1], upTo);
        return step ? [step] : [];
      }))];
      const counts = new Map<string, { nature: string; count: number }>();
      for (const r of rapports) {
        const key = r.nature.toLocaleLowerCase('fr');
        counts.set(key, { nature: counts.get(key)?.nature ?? r.nature, count: (counts.get(key)?.count ?? 0) + 1 });
      }
      const exchangedPairs = new Set(pair.betweenKeys.map(([a, b]) => pairKeyFromNormalized(a, b)));
      return {
        rapports,
        natures: [...counts.values()].sort((a, b) => b.count - a.count),
        shared: valueAt(pair.shared, upTo),
        exchanged: [...exchangedPairs].reduce((n, key) => n + valueAt(this.exchanged.get(key), upTo), 0),
      };
    }));
  }

  private indexReports(): void {
    this.input.steps.forEach((step, order) => {
      const from = nameKey(step.from), to = nameKey(step.to);
      addStep(this.reports, directionKey(from, to), { step, order });
      if (step.mutual) addStep(this.mutualReports, directionKey(from, to), { step, order });
    });
  }

  private indexShared(): void {
    const sceneCount = this.replyEntries.reduce((max, [, replies]) => Math.max(max, replies.length), 0);
    const totals = new Map<string, number>();
    for (let scene = 0; scene < sceneCount; scene++) {
      const present = this.replyEntries.filter(([, replies]) => (replies[scene] ?? 0) > 0).map(([name]) => name);
      for (let i = 0; i < present.length; i++) {
        for (let j = i + 1; j < present.length; j++) {
          const key = exactPairKey(present[i], present[j]);
          const value = (totals.get(key) ?? 0) + 1;
          totals.set(key, value);
          addValue(this.shared, key, scene, value);
        }
      }
    }
  }

  private indexExchanged(): void {
    const totals = new Map<string, number>();
    this.input.sequences.forEach((sequence, scene) => {
      const keys = sequence.map(nameKey);
      const sceneCounts = new Map<string, number>();
      for (let i = 1; i < keys.length; i++) {
        if (keys[i] === keys[i - 1]) continue;
        const key = pairKeyFromNormalized(keys[i], keys[i - 1]);
        sceneCounts.set(key, (sceneCounts.get(key) ?? 0) + 1);
      }
      for (const [key, count] of sceneCounts) {
        const value = (totals.get(key) ?? 0) + count;
        totals.set(key, value);
        addValue(this.exchanged, key, scene, value);
      }
    });
  }

  private presence(): Set<string>[] {
    if (!this.presenceCache) {
      this.presenceCache = this.input.sequences.map((_, scene) => new Set(
        this.replyEntries.filter(([, replies]) => (replies[scene] ?? 0) > 0).map(([name]) => nameKey(name)),
      ));
    }
    return this.presenceCache;
  }

  private groupIndex(groups: MatrixGroup[]): GroupIndex {
    const cached = this.groupIndexes.get(groups);
    if (cached) return cached;
    const presence = this.presence();
    const pairs = groups.map(row => groups.map(col => {
      const between = groupPairs(row.members, col.members);
      const betweenKeys = between.map(([a, b]) => [nameKey(a), nameKey(b)] as [string, string]);
      const shared: TimedValue[] = [];
      let total = 0;
      presence.forEach((present, scene) => {
        if (betweenKeys.some(([a, b]) => present.has(a) && present.has(b))) {
          total++;
          shared.push({ scene, value: total });
        }
      });
      return { between, betweenKeys, shared };
    }));
    const index = { pairs };
    this.groupIndexes.set(groups, index);
    return index;
  }

  private rapport(a: string, b: string, aKey: string, bKey: string, upTo: number): RapportStep | null {
    if (!this.sortedSteps) return rapportAt(this.input.steps, a, b, upTo);
    const forward = stepAt(this.reports.get(directionKey(aKey, bKey)), upTo);
    const back = stepAt(this.mutualReports.get(directionKey(bKey, aKey)), upTo);
    if (!forward) return back?.step ?? null;
    if (!back) return forward.step;
    return back.order > forward.order ? back.step : forward.step;
  }
}

/** La matrice des relations à la scène `upTo` (-1 : au lever du rideau). */
export function relationMatrix(input: MatrixInput, upTo: number): { characters: string[]; cells: (MatrixCell | null)[][] } {
  if (upTo < -1) return relationMatrixLegacy(input, upTo);
  return new RelationMatrixIndex(input).relation(upTo);
}

/** La matrice des relations entre groupes, au même moment : l'intrigue au niveau des camps. */
export function groupMatrix(input: MatrixInput, groups: MatrixGroup[], upTo: number): GroupCell[][] {
  if (upTo < -1) return groupMatrixLegacy(input, groups, upTo);
  return new RelationMatrixIndex(input).group(groups, upTo);
}

/** Ce que deux personnages, ou deux groupes, ont partagé : en toutes lettres pour l'infobulle, abrégé dans la case. */
export function sharedText(shared: number, exchanged: number): string {
  return `${plural(shared, 'scène')} ensemble · ${plural(exchanged, 'réplique échangée', 'répliques échangées')}`;
}
export function sharedCounts(shared: number, exchanged: number): string {
  return `${count(shared)} sc. · ${count(exchanged)} répl.`;
}
