import { nameKey } from './cast';
import { LINK_KINDS, type FixedLink, type RapportStep } from './relations';

export interface CanvasNode {
  id:     string;
  type:   string;
  file?:  string;
  text?:  string;
  x:      number;
  y:      number;
  width:  number;
  height: number;
  color?: string;
}

export interface CanvasEdge {
  id:       string;
  fromNode: string;
  toNode:   string;
  fromEnd:  'none' | 'arrow';
  toEnd:    'none' | 'arrow';
  label:    string;
  color?:   string;
  fromSide?: 'top' | 'right' | 'bottom' | 'left';
  toSide?:   'top' | 'right' | 'bottom' | 'left';
}

export interface CanvasData {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export interface CanvasInput {
  characters: string[];
  steps:      RapportStep[];
  links:      FixedLink[];
  /** Fiche de chaque personnage qui en a une. */
  sheets:     Record<string, string>;
  /** Teinte du groupe de chaque personnage qui en a un. */
  groupHues?: Record<string, number>;
}

const WIDTH = 220;
const HEIGHT = 90;
const RADIUS = 420;
/** Couleur des liens fixes (parenté…) dans Canvas : « 5 », le cyan, à côté des rapports en couleur par défaut. */
const LINK_COLOR = '5';

const nodeId = (name: string) => `personnage-${name}`;

/** Canvas accepte une couleur `#rrggbb` : celle des noms dans l'éditeur, assez soutenue pour le thème clair comme le sombre. */
export function canvasColor(hue: number): string {
  const s = 0.55, l = 0.5;
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/**
 * Les nouveaux venus sont posés en cercle ; ceux que l'auteur a déplacés gardent leur place. Une carte prend la couleur de
 * son groupe ; sans groupe, elle garde celle que l'auteur lui a donnée, sauf si c'est celle d'un groupe qu'elle a quitté.
 */
function placeNodes(names: string[], input: CanvasInput, previous: CanvasData | null): CanvasNode[] {
  const { sheets, groupHues = {} } = input;
  const kept   = new Map((previous?.nodes ?? []).map(n => [n.id, n]));
  const groupColors = new Set(Object.values(groupHues).map(canvasColor));
  return names.map((name, i) => {
    const angle = (2 * Math.PI * i) / Math.max(1, names.length);
    const old   = kept.get(nodeId(name));
    const place = old
      ? { x: old.x, y: old.y, width: old.width, height: old.height }
      : { x: Math.round(RADIUS * Math.cos(angle)), y: Math.round(RADIUS * Math.sin(angle)), width: WIDTH, height: HEIGHT };
    const hue   = groupHues[name];
    const color = hue !== undefined ? canvasColor(hue) : old?.color && !groupColors.has(old.color) ? old.color : undefined;
    const sheet = sheets[name];
    const node: CanvasNode = sheet ? { id: nodeId(name), type: 'file', file: sheet, ...place } : { id: nodeId(name), type: 'text', text: name, ...place };
    return color ? { ...node, color } : node;
  });
}

/** Une flèche par rapport (dans son sens, ou dans les deux s'il est mutuel), étiquetée de son évolution jusqu'au moment choisi. */
function rapportEdges(steps: RapportStep[], upTo: number, canonical: (name: string) => string): CanvasEdge[] {
  const chains = new Map<string, { from: string; to: string; mutual: boolean; natures: string[] }>();
  for (const s of steps.filter(s => s.scene <= upTo)) {
    const [from, to] = s.mutual ? [s.from, s.to].sort((a, b) => nameKey(a).localeCompare(nameKey(b))) : [s.from, s.to];
    const key = `${nameKey(from)}\u0000${nameKey(to)}\u0000${s.mutual}`;
    const chain = chains.get(key) ?? { from: canonical(from), to: canonical(to), mutual: s.mutual, natures: [] };
    if (chain.natures[chain.natures.length - 1] !== s.nature) chain.natures.push(s.nature);
    chains.set(key, chain);
  }
  return [...chains.values()].map((c, i) => ({
    id: `rapport-${i}`, fromNode: nodeId(c.from), toNode: nodeId(c.to),
    fromEnd: c.mutual ? 'arrow' : 'none', toEnd: 'arrow', label: c.natures.join(' → '),
  }));
}

export function relationCanvas(input: CanvasInput, upTo: number, previous: CanvasData | null): CanvasData {
  const names: string[] = [];
  const canonical = (name: string) => {
    const known = names.find(n => nameKey(n) === nameKey(name));
    if (known) return known;
    names.push(name);
    return name;
  };
  input.characters.forEach(canonical);
  const edges = rapportEdges(input.steps, upTo, canonical);
  // GERTRUDE a pour enfant HAMLET, HAMLET a pour parent GERTRUDE : un seul lien, une seule flèche.
  const seen = new Set<string>();
  input.links.forEach((l, i) => {
    const kinds = [l.kind, LINK_KINDS[l.kind]?.inverse ?? l.kind].sort().join('/');
    const key   = `${[nameKey(l.from), nameKey(l.to)].sort().join('\u0000')}\u0000${kinds}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({
      id: `lien-${i}`, fromNode: nodeId(canonical(l.from)), toNode: nodeId(canonical(l.to)),
      fromEnd: 'none', toEnd: 'arrow', label: l.kind, color: LINK_COLOR,
      // Par le bas des cartes : la flèche ne se superpose pas à celle d'un rapport entre les mêmes personnages.
      fromSide: 'bottom', toSide: 'bottom',
    });
  });
  return { nodes: placeNodes(names, input, previous), edges };
}
