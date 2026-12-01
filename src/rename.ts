import { LABEL_RE, frontmatterLineCount } from './parser';
import { nameKey } from './cast';

export interface RenameResult {
  content: string;
  labels: number;
  mentions: number;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Renomme `from` en `to` dans les étiquettes de réplique (`**FROM :**`) et, si demandé,
 * partout ailleurs dans le texte en mot entier et à la casse exacte. Le frontmatter
 * n'est pas touché : il se modifie via l'API de frontmatter d'Obsidian.
 */
export function renameInContent(content: string, from: string, to: string, alsoInText: boolean): RenameResult {
  const lines = content.split('\n');
  const word  = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(from)}(?![\\p{L}\\p{N}])`, 'gu');
  let labels = 0, mentions = 0;

  for (let i = frontmatterLineCount(lines); i < lines.length; i++) {
    const line = lines[i];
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
  return { content: lines.join('\n'), labels, mentions };
}

export function renameInCastValue(value: unknown, from: string, to: string): unknown {
  const fromKey = nameKey(from);
  const toKey   = nameKey(to);

  if (Array.isArray(value)) {
    const hasTarget = value.some(item => itemKey(item) === toKey);
    return value
      .filter(item => !(hasTarget && itemKey(item) === fromKey))
      .map(item => itemKey(item) === fromKey ? renameItem(item, to) : item);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    const entries = Object.entries(value as Record<string, unknown>);
    const target  = entries.find(([k]) => nameKey(k) === toKey);
    for (const [k, v] of entries) {
      if (nameKey(k) !== fromKey) { out[k] = v; continue; }
      if (target) { if (!target[1] && v) out[target[0]] = v; continue; }
      out[to] = v;
    }
    return out;
  }
  return value;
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
