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
    const key = group.toLocaleLowerCase('fr');
    if (!blocks.has(key)) blocks.set(key, { group, items: [] });
    blocks.get(key)!.items.push(item);
  }
  const grouped = [...blocks.values()];
  return loose.length || !grouped.length ? [...grouped, { group: null, items: loose }] : grouped;
}

/** Vrai s'il y a lieu d'afficher des groupes : au moins un personnage en a un. */
export const hasGroups = <T>(blocks: GroupBlock<T>[]) => blocks.some(b => b.group !== null);
