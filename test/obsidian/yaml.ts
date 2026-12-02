// Sous-ensemble de YAML suffisant pour les frontmatters des pièces : scalaires, listes et tables à un niveau.

function scalar(raw: string): unknown {
  const v = raw.trim();
  if (v === '') return null;
  if (/^".*"$/.test(v)) return JSON.parse(v);
  if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'");
  if (v === 'true' || v === 'false') return v === 'true';
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (v === '[]') return [];
  return v;
}

export function parseYaml(text: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  let key: string | null = null;
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const top = line.match(/^([^\s:][^:]*):\s*(.*)$/);
    if (top) {
      key = top[1].trim();
      out[key] = top[2].trim() === '' ? null : scalar(top[2]);
      continue;
    }
    if (key === null) continue;
    const item = line.match(/^\s+-\s+(.*)$/);
    if (item) {
      out[key] = [...((out[key] as unknown[]) ?? []), scalar(item[1])];
      continue;
    }
    const sub = line.match(/^\s+([^:]+):\s*(.*)$/);
    if (sub) out[key] = { ...((out[key] as Record<string, unknown>) ?? {}), [sub[1].trim()]: scalar(sub[2]) };
  }
  return out;
}

function dump(v: unknown): string {
  if (typeof v === 'string') return /^[\w À-ÿ,.'’-]*$/.test(v) && v.trim() === v && v !== '' ? v : JSON.stringify(v);
  return String(v);
}

export function stringifyYaml(obj: Record<string, unknown>): string {
  return Object.entries(obj).map(([k, v]) => {
    if (Array.isArray(v)) return `${k}:\n${v.map(i => `  - ${dump(i)}`).join('\n')}\n`;
    if (v && typeof v === 'object') return `${k}:\n${Object.entries(v).map(([a, b]) => `  ${a}: ${dump(b)}`).join('\n')}\n`;
    return `${k}: ${v === null ? '' : dump(v)}\n`;
  }).join('');
}
