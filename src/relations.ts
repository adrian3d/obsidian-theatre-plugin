import { nameKey } from './cast';

/**
 * Relations entre personnages, en deux sortes :
 * - les liens, fixes (parenté, statut), en propriétés de la fiche ;
 * - les rapports, qui évoluent, en repères `> [!relation] A → B : nature` placés dans la scène où ils changent.
 */

export interface Rapport {
  from:   string;
  to:     string;
  /** `↔` : le rapport vaut dans les deux sens. */
  mutual: boolean;
  nature: string;
  note:   string;
}

export interface RelationMarker extends Rapport {
  line: number;
}

/** Un rapport à un moment de la pièce ; `scene` -1 : au lever du rideau (fiche). */
export interface RelationStep extends Rapport {
  scene:      number;
  sceneTitle: string;
  file:       string;
  line:       number | null;
  /** Personnages du repère qui ne parlent pas dans cette scène : à vérifier. */
  absent?:    string[];
}

const MARKER_RE   = /^\s*>\s*\[!relation\][+-]?\s*(.+?)\s*(<->|↔|->|→|<-|←)\s*(.+?)\s*:\s*(.+?)\s*$/i;
const CALLOUT_RE  = /^\s*>\s*\[!/;
const QUOTE_RE    = /^\s*>\s?(.*)$/;
const INITIAL_RE  = /^\s*[-*]\s+\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]\s*\(([^)]+)\)\s*(?::\s*(.*))?$/;

export function findRelationMarkers(text: string): RelationMarker[] {
  const markers: RelationMarker[] = [];
  let current: RelationMarker | null = null;
  text.split('\n').forEach((line, i) => {
    const m = line.match(MARKER_RE);
    if (m) {
      const reversed = m[2] === '<-' || m[2] === '←';
      current = {
        line: i,
        from: (reversed ? m[3] : m[1]).trim(),
        to:   (reversed ? m[1] : m[3]).trim(),
        mutual: m[2] === '<->' || m[2] === '↔',
        nature: m[4].trim(),
        note: '',
      };
      markers.push(current);
      return;
    }
    const q = current && !CALLOUT_RE.test(line) ? line.match(QUOTE_RE) : null;
    if (current && q) { current.note = `${current.note} ${q[1]}`.trim(); return; }
    current = null;
  });
  return markers;
}

export function relationMarker(r: Rapport): string {
  const head = `> [!relation] ${r.from} ${r.mutual ? '↔' : '→'} ${r.to} : ${r.nature}`;
  return r.note.trim() ? `${head}\n> ${r.note.trim()}` : head;
}

/** Liens fixes de la fiche : propriété, libellé et propriété réciproque dans la fiche de l'autre. */
export const LINK_KINDS: Record<string, { label: string; inverse: string }> = {
  parents:   { label: 'Parents',   inverse: 'enfants' },
  enfants:   { label: 'Enfants',   inverse: 'parents' },
  conjoint:  { label: 'Conjoint',  inverse: 'conjoint' },
  fratrie:   { label: 'Fratrie',   inverse: 'fratrie' },
  relations: { label: 'Relations', inverse: 'relations' },
};

const LINK_RE = /^\s*\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]\s*$/;

export interface FixedLink {
  from: string;
  to:   string;
  /** Propriété de la fiche de `from` : `parents`, `enfants`, `conjoint`, `fratrie`, `relations`. */
  kind: string;
}

/**
 * Les liens d'un personnage, rangés par propriété : ceux de sa fiche, et ceux que les autres fiches
 * déclarent vers lui, lus à l'envers (GERTRUDE a pour enfant HAMLET : HAMLET a pour parent GERTRUDE).
 */
export function characterLinks(links: FixedLink[], name: string): { kind: string; label: string; names: string[] }[] {
  const byKind = new Map<string, string[]>();
  const add = (kind: string, other: string) => {
    const names = byKind.get(kind) ?? [];
    if (!names.some(n => nameKey(n) === nameKey(other))) names.push(other);
    byKind.set(kind, names);
  };
  for (const l of links) {
    if (nameKey(l.from) === nameKey(name)) add(l.kind, l.to);
    else if (nameKey(l.to) === nameKey(name)) add(LINK_KINDS[l.kind]?.inverse ?? l.kind, l.from);
  }
  return Object.entries(LINK_KINDS)
    .filter(([kind]) => byKind.has(kind))
    .map(([kind, { label }]) => ({ kind, label, names: byKind.get(kind)! }));
}

/** Noms visés par une propriété : `[[NOM]]`, `[[NOM|alias]]` ou texte, seuls ou en liste. */
export function linkTargets(value: unknown): string[] {
  const items = Array.isArray(value) ? value : [value];
  return items.flatMap(item => {
    if (typeof item !== 'string' || !item.trim()) return [];
    return [(item.match(LINK_RE)?.[1] ?? item).trim()];
  });
}

/** Rapports au lever du rideau : `- [[NOM]] (nature) : phrase` dans la rubrique « Relations » de la fiche. */
export function initialRapports(sheet: string, character: string): Rapport[] {
  const section = sheet.split(/^## /m).find(part => /^Relations\s*$/m.test(part.split('\n')[0]));
  if (!section) return [];
  return section.split('\n').flatMap(line => {
    const m = line.match(INITIAL_RE);
    return m ? [{ from: character, to: m[1].trim(), mutual: false, nature: m[2].trim(), note: (m[3] ?? '').trim() }] : [];
  });
}

const same = (a: string, b: string) => nameKey(a) === nameKey(b);

/** Le rapport `a` → `b` qui vaut à la scène `scene` : le dernier repère jusque-là, dans ce sens ou mutuel. */
export function rapportAt(steps: RelationStep[], a: string, b: string, scene: number): RelationStep | null {
  let found: RelationStep | null = null;
  for (const s of steps) {
    if (s.scene > scene) break;
    const forward = same(s.from, a) && same(s.to, b);
    const back    = s.mutual && same(s.from, b) && same(s.to, a);
    if (forward || back) found = s;
  }
  return found;
}

/** La frise d'un personnage : ses rapports, partenaire par partenaire, dans l'ordre de la pièce. */
export function timelineOf(steps: RelationStep[], name: string): { partner: string; steps: RelationStep[] }[] {
  const byPartner = new Map<string, { partner: string; steps: RelationStep[] }>();
  for (const s of steps) {
    const partner = same(s.from, name) ? s.to : same(s.to, name) ? s.from : null;
    if (!partner) continue;
    const key = nameKey(partner);
    if (!byPartner.has(key)) byPartner.set(key, { partner, steps: [] });
    byPartner.get(key)!.steps.push(s);
  }
  return [...byPartner.values()];
}
