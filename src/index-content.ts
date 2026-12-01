import { frontmatterLineCount } from './parser';

export interface IndexSection {
  heading: string | null;
  links: string[];
}

interface Area { heading: string | null; start: number; end: number }

const LINK_LINE_RE = /^\s*[-*+]\s+\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]\s*$/;

const norm = (s: string) => s.trim().replace(/\s+/g, ' ');

/**
 * Réécrit les listes de liens de scènes de l'index : chaque section `## Acte` reçoit
 * la liste à jour de ses scènes, à l'emplacement de l'ancienne liste. Seules les lignes
 * réduites à un lien que `isManaged` reconnaît sont remplacées ; le reste est conservé.
 */
export function rebuildIndex(
  content: string,
  sections: IndexSection[],
  isManaged: (linkpath: string) => boolean,
): string {
  const lines = content.split('\n');
  const start = frontmatterLineCount(lines);

  const areas: Area[] = [];
  let current: Area = { heading: null, start, end: lines.length };
  for (let i = start; i < lines.length; i++) {
    const m = lines[i].trim().match(/^##\s+(.+)$/);
    if (!m) continue;
    current.end = i;
    areas.push(current);
    current = { heading: m[1], start: i, end: lines.length };
  }
  areas.push(current);

  const removed = new Set<number>();
  const anchor  = new Map<Area, number>();
  for (const area of areas) {
    for (let i = area.start; i < area.end; i++) {
      const m = lines[i].match(LINK_LINE_RE);
      if (!m || !isManaged(m[1].trim())) continue;
      removed.add(i);
      if (!anchor.has(area)) anchor.set(area, i);
    }
  }

  const inserts  = new Map<number, string[]>();
  const appended: string[] = [];
  for (const section of sections) {
    if (section.links.length === 0) continue;
    const list = section.links.map(l => `- ${l}`);
    const area = section.heading === null
      ? areas[0]
      : areas.find(a => a.heading !== null && norm(a.heading) === norm(section.heading!));

    if (!area) {
      appended.push('', `## ${section.heading}`, '', ...list);
      continue;
    }
    let at = anchor.get(area);
    if (at === undefined) {
      at = area.end;
      while (at > area.start + 1 && lines[at - 1].trim() === '') at--;
    }
    inserts.set(at, [...(inserts.get(at) ?? []), '', ...list, '']);
  }

  const out: string[] = [];
  for (let i = 0; i <= lines.length; i++) {
    out.push(...(inserts.get(i) ?? []));
    if (i < lines.length && !removed.has(i)) out.push(lines[i]);
  }
  out.push(...appended);

  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').trimEnd() + '\n';
}
