import { hueFor, nameKey } from './cast';

/** Le groupe d'une fiche : la propriété `groupe`, texte ou premier élément d'une liste ; null si vide. */
export function groupValue(value: unknown): string | null {
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first === 'number') return String(first);
  return typeof first === 'string' && first.trim() ? first.trim() : null;
}

export interface GroupBlock<T> {
  /** null : les personnages sans groupe. */
  group: string | null;
  items: T[];
}

/**
 * Regroupe en gardant l'ordre reçu (celui de la distribution) : chaque groupe à la place de son premier membre,
 * ceux sans groupe à la fin. Sans aucun groupe, un seul bloc, sans nom.
 */
export function groupBlocks<T>(items: T[], groupOf: (item: T) => string | null): GroupBlock<T>[] {
  const blocks = new Map<string, GroupBlock<T>>();
  const loose: T[] = [];
  for (const item of items) {
    const group = groupOf(item);
    if (group === null) { loose.push(item); continue; }
    const key = groupKey(group);
    if (!blocks.has(key)) blocks.set(key, { group, items: [] });
    blocks.get(key)!.items.push(item);
  }
  const grouped = [...blocks.values()];
  return loose.length || !grouped.length ? [...grouped, { group: null, items: loose }] : grouped;
}

/** Vrai s'il y a lieu d'afficher des groupes : au moins un personnage en a un. */
export const hasGroups = <T>(blocks: GroupBlock<T>[]) => blocks.some(b => b.group !== null);

/** Écart de teinte entre deux membres d'un groupe : ils se distinguent sans quitter la couleur de leur camp. */
const MEMBER_STEP = 24;
/** Part de la portion de cercle d'un groupe que ses membres se partagent ; le reste sépare les groupes voisins. */
const GROUP_SPREAD = 0.6;

export interface GroupHues {
  /** Teinte de chaque personnage rangé dans un groupe, par `nameKey`. */
  members: Map<string, number>;
  /** Teinte de chaque groupe, par nom en minuscules. */
  groups:  Map<string, number>;
}

export const groupKey = (group: string) => group.toLocaleLowerCase('fr');

export const groupLabel = (group: string | null) => group ?? 'Sans groupe';

/** Filtre de groupe des vues : tous, un groupe par sa clé, ou '' pour les personnages sans groupe. */
export const ALL_GROUPS = '*';
export const filterKey = (group: string | null) => (group === null ? '' : groupKey(group));
export const inFilter = (group: string | null, filter: string) => filter === ALL_GROUPS || filterKey(group) === filter;

/**
 * Chaque groupe reçoit une part égale du cercle des teintes, à partir de la teinte du premier ; ses membres prennent des
 * teintes voisines autour de la sienne. Les personnages sans groupe n'y sont pas : ils gardent la teinte de leur nom.
 */
export function groupHues(blocks: GroupBlock<string>[]): GroupHues {
  const named = blocks.filter(b => b.group !== null);
  const result: GroupHues = { members: new Map(), groups: new Map() };
  if (!named.length) return result;
  const width  = 360 / named.length;
  const origin = hueFor(named[0].group!);
  const wrap   = (h: number) => Math.round(((h % 360) + 360) % 360);
  named.forEach((block, i) => {
    const base = origin + i * width;
    const n    = block.items.length;
    const step = n > 1 ? Math.min(MEMBER_STEP, (width * GROUP_SPREAD) / (n - 1)) : 0;
    result.groups.set(groupKey(block.group!), wrap(base));
    block.items.forEach((name, j) => result.members.set(nameKey(name), wrap(base + (j - (n - 1) / 2) * step)));
  });
  return result;
}
