import { LABEL_RE, frontmatterLineCount } from './parser';
import { nameKey } from './cast';

export interface RenameResult {
  content: string;
  labels: number;
  mentions: number;
  /** Noms réécrits dans les repères `> [!relation] A → B : nature`. */
  markers: number;
}

const RELATION_MARKER_RE = /^\s*>\s*\[!relation\]/i;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Renomme `from` en `to` dans les étiquettes de réplique (`**FROM :**`) et, si demandé,
 * partout ailleurs dans le texte en mot entier et à la casse exacte. Le frontmatter
 * n'est pas touché : il se modifie via l'API de frontmatter d'Obsidian.
 */
export function renameInContent(content: string, from: string, to: string, alsoInText: boolean): RenameResult {
  const lines = content.split('\n');
  const word  = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(from)}(?![\\p{L}\\p{N}])`, 'gu');
  let labels = 0, mentions = 0, markers = 0;

  for (let i = frontmatterLineCount(lines); i < lines.length; i++) {
    const line = lines[i];
    // Un repère de relation nomme les personnages : il suit toujours le renommage, comme une étiquette.
    if (RELATION_MARKER_RE.test(line)) {
      lines[i] = line.replace(word, () => { markers++; return to; });
      continue;
    }
    const m    = line.match(LABEL_RE);
    let head = '', body = line;

    if (m) {
      const nameEnd = m[1].length + 2 + m[2].length;
      if (m[2].trim() === from) {
        head = `${m[1]}**${to}${line.slice(nameEnd, m[0].length)}`;
        labels++;
      } else {
        head = line.slice(0, m[0].length);
      }
      body = line.slice(m[0].length);
    }
    if (alsoInText) body = body.replace(word, () => { mentions++; return to; });
    lines[i] = head + body;
  }
  return { content: lines.join('\n'), labels, mentions, markers };
}

export function renameInCastValue(value: unknown, from: string, to: string): unknown {
  if (typeof value === 'string') return (renameInCastList(value.split('\n'), from, to) as string[]).join('\n');
  if (Array.isArray(value)) return renameInCastList(value, from, to);
  if (value && typeof value === 'object') return renameInCastTable(value as Record<string, unknown>, from, to);
  return value;
}

/** Le nouveau nom est déjà dans la distribution (et ce n'est pas le même personnage, à la casse près). */
function mergeTarget<T>(items: T[], keyOf: (item: T) => string | null, from: string, to: string): T | undefined {
  if (nameKey(from) === nameKey(to)) return undefined;
  return items.find(item => keyOf(item) === nameKey(to));
}

function renameInCastList(items: unknown[], from: string, to: string): unknown[] {
  const fromKey = nameKey(from);
  const target  = mergeTarget(items, itemKey, from, to);
  if (target === undefined) return items.map(item => (itemKey(item) === fromKey ? renameItem(item, to) : item));

  const description = itemDescription(items.find(item => itemKey(item) === fromKey));
  return items
    .filter(item => itemKey(item) !== fromKey)
    .map(item => (item === target && description && !itemDescription(item) ? describeItem(item, description) : item));
}

function renameInCastTable(table: Record<string, unknown>, from: string, to: string): Record<string, unknown> {
  const fromKey = nameKey(from);
  const entries = Object.entries(table);
  const target  = mergeTarget(entries, ([k]) => nameKey(k), from, to);
  const out: Record<string, unknown> = {};
  if (target === undefined) {
    for (const [k, v] of entries) out[nameKey(k) === fromKey ? to : k] = v;
    return out;
  }
  const description = entries.find(([k]) => nameKey(k) === fromKey)?.[1];
  for (const [k, v] of entries) {
    if (nameKey(k) === fromKey) continue;
    out[k] = k === target[0] && !v && description ? description : v;
  }
  return out;
}

function itemKey(item: unknown): string | null {
  if (typeof item === 'string') return nameKey(item.split(/[,:—–]/)[0]);
  if (item && typeof item === 'object') {
    const keys = Object.keys(item);
    return keys.length === 1 ? nameKey(keys[0]) : null;
  }
  return null;
}

function renameItem(item: unknown, to: string): unknown {
  if (typeof item === 'string') return item.replace(/^(\s*)[^,:—–]+?(\s*(?:[,:—–].*)?)$/, `$1${to}$2`);
  if (item && typeof item === 'object') return { [to]: Object.values(item)[0] };
  return item;
}

const ITEM_RE = /^\s*[^,:—–]+?\s*[,:—–]\s*(.+)$/;

function itemDescription(item: unknown): unknown {
  if (typeof item === 'string') return item.match(ITEM_RE)?.[1] ?? null;
  if (item && typeof item === 'object') return Object.values(item)[0] ?? null;
  return null;
}

function describeItem(item: unknown, description: unknown): unknown {
  if (typeof item === 'string') return `${item.trimEnd()}, ${description}`;
  if (item && typeof item === 'object') return { [Object.keys(item)[0]]: description };
  return item;
}
