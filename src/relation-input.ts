import { fold, nameKey } from './cast';

/** Où en est la saisie d'un repère `> [!relation] A → B : nature`, et ce qui reste à compléter. */
export type RelationInput =
  | { stage: 'callout'; start: number; query: string }
  | { stage: 'from'; start: number; query: string }
  | { stage: 'arrow'; start: number; query: string; from: string }
  | { stage: 'to'; start: number; query: string; from: string }
  | { stage: 'nature'; start: number; query: string; from: string; to: string };

const CALLOUT_RE = /^(\s*>\s*)(\[!?[a-zA-Z]*)$/;
const HEAD_RE    = /^\s*>\s*\[!relation\][+-]?\s+/i;
const ARROW_RE   = /^(.+?)\s*(<->|↔|->|→|<-|←)\s*/;
/** Ce qu'on tape pour une flèche : `-`, `->`, `<`, `<-`, `<->`, ou déjà la flèche. */
const PARTIAL_ARROW_RE = /^[<>\-→↔←]{0,3}$/;

const known = (names: string[], text: string) => names.find(n => nameKey(n) === nameKey(text.trim())) ?? null;

/** La saisie en cours, d'après le texte de la ligne avant le curseur ; null hors d'un repère de relation. */
export function relationInputAt(before: string, names: string[]): RelationInput | null {
  const callout = before.match(CALLOUT_RE);
  if (callout) {
    const typed = callout[2].replace(/^\[!?/, '').toLowerCase();
    return 'relation'.startsWith(typed) ? { stage: 'callout', start: callout[1].length, query: typed } : null;
  }

  const head = before.match(HEAD_RE);
  if (!head) return null;
  const start = head[0].length;
  const rest  = before.slice(start);

  const colon = rest.indexOf(':');
  if (colon >= 0) {
    const arrow = rest.slice(0, colon).match(ARROW_RE);
    if (!arrow) return null;
    const to    = rest.slice(arrow[0].length, colon).trim();
    const query = rest.slice(colon + 1).replace(/^\s+/, '');
    return { stage: 'nature', start: before.length - query.length, query, from: arrow[1].trim(), to };
  }

  const arrow = rest.match(ARROW_RE);
  if (arrow) {
    const query = rest.slice(arrow[0].length);
    return { stage: 'to', start: start + arrow[0].length, query, from: arrow[1].trim() };
  }

  // Le nom est complet quand il est suivi d'une espace et d'un début de flèche : « LE SPECTRE » a une espace.
  const spaced = rest.match(/^(.+?)\s+(\S{0,3})$/);
  if (spaced && PARTIAL_ARROW_RE.test(spaced[2]) && /\s$|[<>\-→↔←]$/.test(rest)) {
    const from = known(names, spaced[1]);
    if (from) return { stage: 'arrow', start: before.length - spaced[2].length, query: spaced[2], from };
  }
  return { stage: 'from', start, query: rest };
}

/** Rapports courants, proposés après ceux que la pièce emploie déjà. */
export const COMMON_RAPPORTS = [
  'amour', 'amitié', 'admiration', 'confiance', 'respect', 'protection', 'désir', 'loyauté',
  'méfiance', 'jalousie', 'rivalité', 'colère', 'mépris', 'crainte', 'haine', 'rejet', 'trahison', 'indifférence',
];

/** Rapports à proposer : ceux de la pièce par fréquence, puis les courants ; filtrés sans casse ni accents. */
export function rankNatures(used: Map<string, number>, query: string): { nature: string; uses: number }[] {
  const q = fold(query.trim());
  const seen = new Set<string>();
  const all = [
    ...[...used].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).map(([nature, uses]) => ({ nature, uses })),
    ...COMMON_RAPPORTS.map(nature => ({ nature, uses: 0 })),
  ].filter(({ nature }) => {
    const key = fold(nature);
    if (seen.has(key)) return false;
    seen.add(key);
    return key.includes(q) && key !== q;
  });
  return [...all.filter(n => fold(n.nature).startsWith(q)), ...all.filter(n => !fold(n.nature).startsWith(q))];
}

/** Personnages à proposer : ceux de la scène d'abord, filtrés sans casse ni accents, sans `except`. */
export function rankCharacters(names: string[], sceneNames: string[], query: string, except?: string): { name: string; inScene: boolean }[] {
  const q = fold(query.trim());
  const inScene = new Set(sceneNames.map(nameKey));
  return names
    .filter(n => (!except || nameKey(n) !== nameKey(except)) && fold(n).includes(q))
    .map(name => ({ name, inScene: inScene.has(nameKey(name)) }))
    .sort((a, b) => Number(b.inScene) - Number(a.inScene) || Number(fold(b.name).startsWith(q)) - Number(fold(a.name).startsWith(q)) || a.name.localeCompare(b.name, 'fr'));
}
