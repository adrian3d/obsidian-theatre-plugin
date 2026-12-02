import type { ScriptItem } from './script';

export type PageSize = 'A4' | 'A5' | 'Letter';

export const PAGE_MM: Record<PageSize, [number, number]> = {
  A4:     [210, 297],
  A5:     [148, 210],
  Letter: [215.9, 279.4],
};

/** Réglages de mise en page communs aux exports (l'EPUB ignore ceux de la page) ; longueurs en millimètres, tailles en points. */
export interface LayoutOptions {
  pageSize:            PageSize;
  marginTop:           number;
  marginBottom:        number;
  marginLeft:          number;
  marginRight:         number;
  font:                'serif' | 'sans' | 'mono';
  fontSize:            number;
  lineHeight:          number;
  justify:             boolean;
  paragraphIndent:     number;
  headingAlign:        'center' | 'left';
  headingCaps:         boolean;
  headingBold:         boolean;
  sceneNewPage:        boolean;
  namePosition:        'indented' | 'center' | 'left' | 'inline';
  nameCase:            'caps' | 'small-caps';
  nameBold:            boolean;
  dialogueIndent:      number;
  dialogueRightIndent: number;
  openingAside:        'keep' | 'with-name' | 'own-line';
  stageAlign:          'center' | 'left' | 'justify';
  stageIndent:         number;
  stageParens:         boolean;
  stageSmall:          boolean;
  numbering:           'none' | 'verses' | 'replies';
  notesColumn:         number;
  runningHeads:        'none' | 'header' | 'footer';
  runningTitle:        boolean;
  pageNumber:          'none' | 'bottom-center' | 'bottom-right' | 'top-right';
  pageNumberStyle:     'page' | 'act-scene-page';
}

export interface LayoutPreset {
  id:          string;
  label:       string;
  subtitle:    string;
  description: string;
  sceneCast:   boolean;
  options:     LayoutOptions;
  saved?:      boolean;
}

/** Modèle enregistré par l'utilisateur, tel que conservé dans les réglages. */
export interface SavedLayout {
  name:      string;
  sceneCast: boolean;
  options:   Partial<LayoutOptions>;
}

const MANUSCRIPT: LayoutOptions = {
  pageSize: 'A4', marginTop: 30, marginBottom: 25, marginLeft: 30, marginRight: 30,
  font: 'serif', fontSize: 12, lineHeight: 1.5, justify: false, paragraphIndent: 0,
  headingAlign: 'center', headingCaps: false, headingBold: true, sceneNewPage: false,
  namePosition: 'indented', nameCase: 'caps', nameBold: true, dialogueIndent: 50, dialogueRightIndent: 30,
  openingAside: 'keep', stageAlign: 'center', stageIndent: 20, stageParens: true, stageSmall: true,
  numbering: 'none', notesColumn: 0,
  runningHeads: 'header', runningTitle: false, pageNumber: 'bottom-center', pageNumberStyle: 'page',
};

export const LAYOUT_PRESETS: LayoutPreset[] = [
  {
    id: 'manuscript', label: 'Manuscrit de travail', subtitle: 'A4', sceneCast: false,
    description: 'Répliques en retrait sous le nom, didascalies centrées.',
    options: MANUSCRIPT,
  },
  {
    id: 'edition', label: 'Édition', subtitle: 'Livre · A5', sceneCast: true,
    description: 'Noms centrés en petites capitales, texte justifié, vers numérotés.',
    options: {
      ...MANUSCRIPT,
      pageSize: 'A5', marginTop: 17, marginBottom: 18, marginLeft: 18, marginRight: 18,
      fontSize: 10.5, lineHeight: 1.38, justify: true, paragraphIndent: 6,
      headingCaps: true, headingBold: false,
      namePosition: 'center', nameCase: 'small-caps', nameBold: false, dialogueIndent: 0, dialogueRightIndent: 0,
      openingAside: 'with-name', stageAlign: 'justify', stageIndent: 6, stageParens: false, stageSmall: false,
      numbering: 'verses', runningTitle: true,
    },
  },
  {
    id: 'submission', label: 'Tapuscrit de soumission', subtitle: 'Comités de lecture · A4', sceneCast: false,
    description: 'Times 12, interligne 1,5 ; noms en gras à gauche, au-dessus de la réplique.',
    options: {
      ...MANUSCRIPT,
      marginTop: 25, marginBottom: 25, marginLeft: 25, marginRight: 25,
      headingAlign: 'left', headingCaps: true, headingBold: false,
      namePosition: 'left', dialogueIndent: 0, dialogueRightIndent: 0,
      openingAside: 'with-name', stageAlign: 'left', stageIndent: 0, stageParens: false, stageSmall: false,
      runningTitle: true,
    },
  },
  {
    id: 'us', label: 'Format anglo-saxon', subtitle: 'Stage play · Lettre US', sceneCast: false,
    description: 'Courier 12, nom centré, didascalies en fort retrait, page acte-scène-page.',
    options: {
      ...MANUSCRIPT,
      pageSize: 'Letter', marginTop: 25.4, marginBottom: 25.4, marginLeft: 38.1, marginRight: 25.4,
      font: 'mono', lineHeight: 1.15, headingBold: false, sceneNewPage: true,
      namePosition: 'center', nameBold: false, dialogueIndent: 0, dialogueRightIndent: 0,
      openingAside: 'own-line', stageAlign: 'left', stageIndent: 63.5, stageSmall: false,
      runningHeads: 'none', pageNumber: 'top-right', pageNumberStyle: 'act-scene-page',
    },
  },
  {
    id: 'prompt-book', label: 'Cahier de régie', subtitle: 'Répétitions · A4', sceneCast: false,
    description: 'Colonne de notes à droite, répliques numérotées, une scène par page.',
    options: {
      ...MANUSCRIPT,
      marginTop: 22, marginBottom: 15, marginLeft: 26, marginRight: 15,
      font: 'sans', fontSize: 10.5, lineHeight: 1.45,
      headingAlign: 'left', headingCaps: true, sceneNewPage: true,
      namePosition: 'left', dialogueIndent: 0, dialogueRightIndent: 0,
      openingAside: 'with-name', stageAlign: 'left', stageIndent: 0, stageParens: false, stageSmall: false,
      numbering: 'replies', notesColumn: 62, runningTitle: true, pageNumber: 'bottom-right',
    },
  },
];

export const DEFAULT_LAYOUT: LayoutOptions = MANUSCRIPT;

/** Réglages enregistrés complétés par les valeurs par défaut : une version plus récente peut ajouter des réglages. */
export function normalizeLayout(saved: Partial<LayoutOptions> | null | undefined): LayoutOptions {
  return { ...DEFAULT_LAYOUT, ...(saved ?? {}) };
}

/** Modèle qui correspond aux réglages ; avec `sceneCast`, le choix des personnages présents doit correspondre aussi. */
export function presetOf(o: LayoutOptions, presets: LayoutPreset[] = LAYOUT_PRESETS, sceneCast?: boolean): LayoutPreset | undefined {
  const keys = Object.keys(DEFAULT_LAYOUT) as (keyof LayoutOptions)[];
  return presets.find(p => keys.every(k => p.options[k] === o[k]) && (sceneCast === undefined || p.sceneCast === sceneCast));
}

const PAGE_LABEL: Record<PageSize, string> = { A4: 'A4', A5: 'A5', Letter: 'Lettre US' };

export function savedPresets(saved: SavedLayout[] | null | undefined): LayoutPreset[] {
  return (saved ?? []).map(s => {
    const options = normalizeLayout(s.options);
    return {
      id: `saved:${s.name}`, label: s.name, subtitle: `Mon modèle · ${PAGE_LABEL[options.pageSize]}`,
      description: 'Modèle enregistré.', sceneCast: s.sceneCast, options, saved: true,
    };
  });
}

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase('fr') === b.trim().toLocaleLowerCase('fr');

export function isBuiltinName(name: string): boolean {
  return LAYOUT_PRESETS.some(p => sameName(p.label, name));
}

export function hasSavedName(saved: SavedLayout[], name: string): boolean {
  return saved.some(s => sameName(s.name, name));
}

/** Un modèle du même nom est remplacé à sa place et garde son nom d'origine, sinon le nouveau va à la fin. */
export function saveLayout(saved: SavedLayout[], entry: SavedLayout): SavedLayout[] {
  const i = saved.findIndex(s => sameName(s.name, entry.name));
  if (i < 0) return [...saved, entry];
  return saved.map((s, j) => (j === i ? { ...entry, name: s.name } : s));
}

export function removeLayout(saved: SavedLayout[], name: string): SavedLayout[] {
  return saved.filter(s => !sameName(s.name, name));
}

/** Largeur du texte : la page moins les marges et la colonne de notes. */
export function textWidth(o: LayoutOptions): number {
  return PAGE_MM[o.pageSize][0] - o.marginLeft - o.marginRight - notesSpan(o);
}

/** Place prise à droite par la colonne de notes, filet et blanc compris. */
export function notesSpan(o: LayoutOptions): number {
  return o.notesColumn > 0 ? o.notesColumn + 5 : 0;
}

export interface Place { act: string; scene: string; actNo: number; sceneNo: number }

export interface ReplyLine { text: string; number: number | null }

export type LaidItem =
  | { kind: 'title' | 'author' | 'charListHeading' | 'charListItem' | 'act' | 'scene' | 'sceneCast' | 'stage' | 'text'; text: string; at: Place }
  | { kind: 'cue'; name: string; text: string; at: Place }
  | {
      kind:   'reply';
      /** null : suite d'une réplique interrompue par une didascalie. */
      name:   string | null;
      aside:  string | null;
      number: number | null;
      verse:  boolean;
      lines:  ReplyLine[];
      at:     Place;
    };

const OPENING_ASIDE = /^\*\(([^*]+)\)\*\s*/;

/** Petites capitales : le nom écrit en capitales n'aurait que des grandes capitales. */
export function displayName(name: string, o: LayoutOptions): string {
  if (o.nameCase !== 'small-caps') return name;
  return name.toLocaleLowerCase('fr').replace(/(^|[\s\-'’])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toLocaleUpperCase('fr'));
}

/** Vrai si la parenthèse ouvrante du début se referme au dernier caractère : « (Il sort) puis (revient) » non. */
function wrappedInParens(text: string): boolean {
  if (!text.startsWith('(') || !text.endsWith(')')) return false;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    if (text[i] === ')') depth--;
    if (depth === 0) return i === text.length - 1;
  }
  return false;
}

export function stageText(text: string, o: LayoutOptions): string {
  const trimmed = text.trim();
  const inner   = wrappedInParens(trimmed) ? trimmed.slice(1, -1) : trimmed;
  return o.stageParens ? `(${inner})` : inner;
}

/**
 * Regroupe nom et texte en répliques, isole la didascalie d'ouverture, numérote vers et répliques,
 * et situe chaque bloc dans son acte et sa scène. `start` sert aux aperçus, pris en cours de pièce.
 */
export function applyLayout(items: ScriptItem[], o: LayoutOptions, start = { verse: 1, reply: 1 }): LaidItem[] {
  const out: LaidItem[] = [];
  let at: Place = { act: '', scene: '', actNo: 0, sceneNo: 0 };
  let verse = start.verse - 1;
  let reply = start.reply - 1;
  let pendingName: string | null = null;

  const pushReply = (name: string | null, raw: string[]) => {
    let lines = [...raw];
    let aside: string | null = null;
    if (name !== null && o.openingAside !== 'keep' && lines.length > 0) {
      const m = lines[0].match(OPENING_ASIDE);
      if (m) {
        aside = m[1].trim();
        lines[0] = lines[0].slice(m[0].length);
        if (!lines[0]) lines = lines.slice(1);
      }
    }
    const isVerse = lines.length > 1;
    out.push({
      kind:   'reply',
      name,
      aside,
      number: name !== null && o.numbering === 'replies' ? ++reply : null,
      verse:  isVerse,
      lines:  lines.map(text => {
        if (!isVerse) return { text, number: null };
        verse++;
        return { text, number: o.numbering === 'verses' && verse % 5 === 0 ? verse : null };
      }),
      at,
    });
  };

  const flushName = () => {
    if (pendingName !== null) pushReply(pendingName, []);
    pendingName = null;
  };

  for (const item of items) {
    if (item.kind === 'dialogue') {
      pushReply(pendingName, item.lines);
      pendingName = null;
      continue;
    }
    flushName();
    if (item.kind === 'character') { pendingName = item.text; continue; }
    if (item.kind === 'cue') { out.push({ ...item, at }); continue; }
    if (item.kind === 'act')   at = { act: item.text, scene: '', actNo: at.actNo + 1, sceneNo: 0 };
    if (item.kind === 'scene') at = { ...at, scene: item.text, sceneNo: at.sceneNo + 1 };
    const text = item.kind === 'stage' ? stageText(item.text, o) : item.text;
    out.push({ kind: item.kind, text, at });
  }
  flushName();
  return out;
}

export type BandToken = 'title' | 'act' | 'scene' | 'page';
export interface Band { left: BandToken[]; center: BandToken[]; right: BandToken[] }

/** Ce qu'on écrit dans l'en-tête et le pied de page, et où. */
export function bands(o: LayoutOptions, hasActs: boolean): { head: Band; foot: Band } {
  const head: Band = { left: [], center: [], right: [] };
  const foot: Band = { left: [], center: [], right: [] };
  const where = (b: 'header' | 'footer') => (b === 'header' ? head : foot);
  const place: BandToken[] = hasActs ? ['act', 'scene'] : ['scene'];

  if (o.runningHeads !== 'none') {
    const band = where(o.runningHeads);
    if (o.runningTitle) { band.left = ['title']; band.right = place; } else band.center = place;
  }
  if (o.pageNumber !== 'none') {
    const band = o.pageNumber === 'top-right' ? head : foot;
    const slot = o.pageNumber === 'bottom-center' ? 'center' : 'right';
    const free = band[slot].length === 0 ? slot : band.right.length === 0 ? 'right' : slot;
    band[free] = [...band[free], 'page'];
  }
  return { head, foot };
}

export const BAND_SEPARATOR = ' — ';

/** Page qui ouvre un acte : comme dans un livre, pas de titre courant, le numéro seul. */
export function openingBand(b: Band): Band {
  const pages = (t: BandToken[]) => t.filter(x => x === 'page');
  return { left: pages(b.left), center: pages(b.center), right: pages(b.right) };
}

/** Un champ numérique vidé ou négatif reprend la valeur du manuscrit plutôt que de casser la mise en page. */
export function withValidNumbers(o: LayoutOptions): LayoutOptions {
  const out = { ...o } as Record<string, unknown>;
  for (const [k, v] of Object.entries(DEFAULT_LAYOUT)) {
    const n = out[k];
    if (typeof v === 'number' && (typeof n !== 'number' || !Number.isFinite(n) || n < 0)) out[k] = v;
  }
  return out as unknown as LayoutOptions;
}
