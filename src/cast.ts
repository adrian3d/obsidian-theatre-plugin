import { CHARACTER_RE, frontmatterLineCount } from './parser';

export interface CastMember {
  name: string;
  description: string;
}

export interface NameIssue {
  kind: 'typo' | 'not-in-cast';
  suggestion?: string;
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
    if (typeof item === 'string' || typeof item === 'number') {
      // YAML lit `- 1789` comme un nombre : c'est pourtant un nom, comme une clé de table.
      const m = String(item).trim().match(CAST_ITEM_RE);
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

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Un nom est suspect s'il ressemble à un nom déclaré dans la distribution, ou à un nom
 * plus fréquent alors qu'il apparaît lui-même au plus deux fois (faute de frappe typique).
 * Une variante de casse ou d'accents d'un nom plus fréquent est toujours signalée.
 */
export function findSuspiciousNames(counts: Map<string, number>, cast: CastMember[]): Map<string, NameIssue> {
  const declaredExact = new Set(cast.map(m => m.name));
  const declaredKeys  = new Set(cast.map(m => nameKey(m.name)));
  const candidates    = new Set([...counts.keys(), ...declaredExact]);
  const issues        = new Map<string, NameIssue>();

  for (const [name, count] of counts) {
    if (declaredExact.has(name)) continue;
    const folded = fold(name);
    let best: { name: string; distance: number; count: number } | null = null;

    for (const other of candidates) {
      if (other === name) continue;
      const otherCount    = counts.get(other) ?? 0;
      const otherDeclared = declaredExact.has(other);
      const otherFolded   = fold(other);
      let distance: number;

      if (otherFolded === folded) {
        if (!otherDeclared && otherCount <= count) continue;
        distance = 0;
      } else {
        if (!otherDeclared && !(count <= 2 && otherCount > count)) continue;
        distance = levenshtein(folded, otherFolded);
        const tolerance = Math.min(folded.length, otherFolded.length) >= 6 ? 2 : 1;
        if (distance > tolerance) continue;
      }
      if (!best || distance < best.distance || (distance === best.distance && otherCount > best.count)) {
        best = { name: other, distance, count: otherCount };
      }
    }

    if (best) issues.set(name, { kind: 'typo', suggestion: best.name });
    else if (cast.length > 0 && !declaredKeys.has(nameKey(name))) issues.set(name, { kind: 'not-in-cast' });
  }
  return issues;
}

/** La distribution avec un personnage de plus, dans la forme où l'auteur l'a écrite (liste, table ou texte). */
export function addToCastValue(value: unknown, name: string): unknown {
  if (parseCast(value).some(m => nameKey(m.name) === nameKey(name))) return value;
  if (Array.isArray(value)) return [...value, name];
  if (typeof value === 'string' && value.trim()) return `${value.trimEnd()}\n${name}`;
  if (value && typeof value === 'object') return { ...value, [name]: null };
  return [name];
}

/** Ceux qui parlent dans le texte sans être dans la distribution, fautes de frappe d'un nom connu écartées. */
export function castProposals(content: string, cast: CastMember[]): string[] {
  const counts = new Map<string, number>();
  for (const name of speakerHistory(content.split('\n'), Infinity)) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...findSuspiciousNames(counts, cast)].filter(([, issue]) => issue.kind === 'not-in-cast').map(([name]) => name);
}

export function hueFor(name: string): number {
  let h = 0;
  for (const ch of nameKey(name)) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return Math.round(((h % 997) * 137.508) % 360);
}
