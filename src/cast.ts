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

export function hueFor(name: string): number {
  let h = 0;
  for (const ch of nameKey(name)) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return Math.round(((h % 997) * 137.508) % 360);
}
