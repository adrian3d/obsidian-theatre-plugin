import { nameKey } from './cast';
import type { FixedLink } from './relations';

/** Liens de parenté de la fiche ; `relations` (« lié à ») n'en fait pas partie. */
export const KINSHIP_KINDS = ['parents', 'enfants', 'conjoint', 'fratrie'] as const;

export interface Family {
  /** Personnage d'où part l'arbre : un ancêtre, sans parents connus. */
  root:    string;
  members: string[];
}

/**
 * Les familles de la pièce : chaque ensemble de personnages reliés par la parenté, avec l'ancêtre d'où dessiner
 * l'arbre (le premier sans parents de la distribution, de préférence avec des enfants).
 */
export function families(links: FixedLink[], characters: string[]): Family[] {
  const kin = links.filter(l => (KINSHIP_KINDS as readonly string[]).includes(l.kind));
  const display = new Map<string, string>();
  for (const name of [...characters, ...kin.flatMap(l => [l.from, l.to])]) {
    if (!display.has(nameKey(name))) display.set(nameKey(name), name);
  }

  const neighbours = new Map<string, Set<string>>();
  const hasParents = new Set<string>();
  const hasChildren = new Set<string>();
  for (const l of kin) {
    const [a, b] = [nameKey(l.from), nameKey(l.to)];
    for (const [x, y] of [[a, b], [b, a]]) {
      if (!neighbours.has(x)) neighbours.set(x, new Set());
      neighbours.get(x)!.add(y);
    }
    if (l.kind === 'parents') { hasParents.add(a); hasChildren.add(b); }
    if (l.kind === 'enfants') { hasParents.add(b); hasChildren.add(a); }
  }

  const order = [...display.keys()];
  const seen = new Set<string>();
  const result: Family[] = [];
  for (const start of order) {
    if (seen.has(start) || !neighbours.has(start)) continue;
    const members: string[] = [];
    const queue = [start];
    seen.add(start);
    while (queue.length) {
      const key = queue.shift()!;
      members.push(key);
      for (const next of neighbours.get(key) ?? []) if (!seen.has(next)) { seen.add(next); queue.push(next); }
    }
    const inOrder = order.filter(k => members.includes(k));
    const roots   = inOrder.filter(k => !hasParents.has(k));
    const root    = roots.find(k => hasChildren.has(k)) ?? roots[0] ?? inOrder[0];
    result.push({ root: display.get(root)!, members: inOrder.map(k => display.get(k)!) });
  }
  return result;
}
