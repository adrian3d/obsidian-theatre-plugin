import { parseDocument } from './parser';
import { fold, matchCharacters } from './cast';
import type { Block } from './types';

export const COMMON_STAGES = [
  'Un temps.', 'Un long temps.', 'Silence.', 'Un long silence.',
  'Il entre.', 'Elle entre.', 'Ils entrent.', 'Il sort.', 'Elle sort.', 'Ils sortent.',
  'Noir.', 'Lumière.', 'La lumière baisse.', 'Musique.', 'Rideau.',
];

export const COMMON_ASIDES = [
  '(à part)', '(un temps)', '(bas)', '(haut)', '(à voix basse)', '(riant)', '(souriant)',
  '(ironique)', '(hésitant)', '(hésitante)', '(se retournant)', '(montrant la porte)',
];

export interface StageUsage {
  /** Didascalies seules sur leur ligne. */
  lines: Map<string, number>;
  /** Didascalies en ligne d'une réplique, entre parenthèses. */
  asides: Map<string, number>;
}

const INLINE_ASIDE_RE = /\*(\([^*()]+\))\*/g;

const bump = (map: Map<string, number>, key: string, n = 1) => map.set(key, (map.get(key) ?? 0) + n);

export function collectStageDirections(content: string): StageUsage {
  return collectStageDirectionsFromBlocks(parseDocument(content));
}

/** Variante pour les analyseurs qui partagent déjà les blocs du document. */
export function collectStageDirectionsFromBlocks(blocks: Block[]): StageUsage {
  const usage: StageUsage = { lines: new Map(), asides: new Map() };
  for (const b of blocks) {
    if (b.type === 'stage') bump(usage.lines, b.text.trim());
    const spoken = b.type === 'character' ? b.dialogue ?? '' : b.type === 'continuation' ? b.text : '';
    for (const m of spoken.matchAll(INLINE_ASIDE_RE)) bump(usage.asides, m[1]);
  }
  return usage;
}

export function mergeUsage(into: StageUsage, from: StageUsage): void {
  for (const [k, n] of from.lines) bump(into.lines, k, n);
  for (const [k, n] of from.asides) bump(into.asides, k, n);
}

/** Didascalies déjà employées dans la pièce (les plus fréquentes d'abord), puis les courantes. */
export function rankStageSuggestions(used: Map<string, number>, common: string[], query: string): string[] {
  const usedOrder = [...used]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
    .map(([text]) => text);
  const usedKeys = new Set(usedOrder.map(fold));
  return matchCharacters([...usedOrder, ...common.filter(c => !usedKeys.has(fold(c)))], query);
}
