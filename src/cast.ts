import { CHARACTER_RE, frontmatterLineCount } from './parser';

export interface CastMember {
  name: string;
  description: string;
}

const CAST_ITEM_RE = /^([^,:—–]+?)\s*(?:[,:—–]\s*(.*))?$/;

export function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleUpperCase('fr-FR');
}

export function fold(name: string): string {
  return nameKey(name).normalize('NFD').replace(/\p{M}/gu, '');
}

/** Accepte `personnages:` en liste (`- HAMLET, prince de Danemark`) ou en table (`HAMLET: prince de Danemark`). */
export function parseCast(value: unknown): CastMember[] {
  const members: CastMember[] = [];
  const add = (name: unknown, description: unknown) => {
    const n = typeof name === 'string' || typeof name === 'number' ? String(name).trim() : '';
    if (n) members.push({ name: n, description: description == null ? '' : String(description).trim() });
  };
  const addEntry = (item: unknown) => {
    if (typeof item === 'string') {
      const m = item.trim().match(CAST_ITEM_RE);
      if (m) add(m[1], m[2]);
    } else if (item && typeof item === 'object') {
      for (const [k, v] of Object.entries(item)) add(k, v);
    }
  };

  if (Array.isArray(value)) value.forEach(addEntry);
  else if (typeof value === 'string') value.split('\n').forEach(addEntry);
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) add(k, v);

  const seen = new Set<string>();
  return members.filter(m => {
    const k = nameKey(m.name);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function speakerHistory(lines: string[], uptoLine: number): string[] {
  const speakers: string[] = [];
  for (let i = frontmatterLineCount(lines); i < Math.min(uptoLine, lines.length); i++) {
    const m = lines[i].trim().match(CHARACTER_RE);
    if (m) speakers.push(m[1].trim());
  }
  return speakers;
}

/**
 * Ordre de proposition : celui qui a parlé avant le dernier interlocuteur (alternance
 * d'un dialogue), puis les autres du plus récent au plus ancien, puis le reste
 * alphabétiquement ; le dernier interlocuteur passe en fin de liste.
 */
export function rankSpeakers(names: string[], history: string[]): { names: string[]; predicted: string | null } {
  const byKey = new Map(names.map(n => [nameKey(n), n]));
  const recent: string[] = [];
  for (let i = history.length - 1; i >= 0; i--) {
    const k = nameKey(history[i]);
    if (byKey.has(k) && !recent.includes(k)) recent.push(k);
  }
  const rest = [...byKey.keys()]
    .filter(k => !recent.includes(k))
    .sort((a, b) => byKey.get(a)!.localeCompare(byKey.get(b)!, 'fr'));
  const ordered = [...recent.slice(1), ...rest, ...recent.slice(0, 1)];
  return {
    names:     ordered.map(k => byKey.get(k)!),
    predicted: recent.length > 1 ? byKey.get(recent[1])! : null,
  };
}

export function matchCharacters(names: string[], query: string): string[] {
  const q = fold(query);
  if (!q) return names;
  const rank = (name: string): number => {
    const f = fold(name);
    if (f.startsWith(q)) return 0;
    if (f.split(/[\s\-'’]+/).some(w => w.startsWith(q))) return 1;
    return f.includes(q) ? 2 : 3;
  };
  return names
    .map((name, i) => ({ name, i, r: rank(name) }))
    .filter(x => x.r < 3)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map(x => x.name);
}

export function hueFor(name: string): number {
  let h = 0;
  for (const ch of nameKey(name)) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return Math.round(((h % 997) * 137.508) % 360);
}
