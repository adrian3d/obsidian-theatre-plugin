import type { Block } from './types';
import { parseDocument, countCharacterLines } from './parser';
import { nameKey, type CastMember } from './cast';
import { stripNotes } from './notes';
import { frenchTypography } from './typography';
import type { LayoutOptions } from './layout';

/** Options choisies par l'utilisateur dans la modale d'export (ODT ou PDF). */
export interface ExportOptions {
  includeCharacterList:  boolean;
  characterListOrder:    'cast' | 'appearance' | 'lines';
  includeSceneCast:      boolean;                // personnages présents au début de chaque scène
  frenchTypography:      boolean;
  layout:                LayoutOptions;
  /** Texte d'un rôle : ses scènes et ses répliques, chacune précédée de sa réplique d'appel. */
  role?:                 string | null;
}

export type PlainKind =
  | 'title' | 'author' | 'charListHeading' | 'charListItem' | 'act' | 'scene' | 'sceneCast' | 'character' | 'stage';

/**
 * La pièce mise en page, indépendamment du format de sortie. `dialogue` et `text` gardent
 * leur *italique* et leur **gras** Markdown, que chaque format traduit à sa façon.
 */
export type ScriptItem =
  | { kind: PlainKind; text: string }
  | { kind: 'dialogue'; lines: string[] }
  | { kind: 'text'; text: string }
  /** Réplique d'appel : la fin de la réplique qui précède celle du rôle. */
  | { kind: 'cue'; name: string; text: string };

/** Personnages présents dans chaque scène : index du bloc `scene` → noms, dans l'ordre d'apparition. */
function buildSceneCasts(blocks: Block[]): Map<number, string[]> {
  const result    = new Map<number, string[]>();
  let sceneIdx    = -1;
  let sceneChars: string[] = [];
  let seen        = new Set<string>();

  const flush = () => { if (sceneIdx >= 0) result.set(sceneIdx, sceneChars); };

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'scene') {
      flush();
      sceneIdx   = i;
      sceneChars = [];
      seen       = new Set<string>();
    } else if (b.type === 'act') {
      flush();
      sceneIdx = -1;
    } else if (b.type === 'character' && b.character && sceneIdx >= 0 && !seen.has(b.character)) {
      seen.add(b.character);
      sceneChars.push(b.character);
    }
  }
  flush();
  return result;
}

/**
 * Personnages pour la liste d'ouverture. Les rôles muets déclarés dans la distribution
 * y figurent aussi ; la forme du nom est celle des répliques quand elle existe.
 */
function characterList(
  blocks: Block[],
  raw: string,
  cast: CastMember[],
  order: ExportOptions['characterListOrder'],
): string[] {
  const spoken: string[] = [];
  const spokenKeys = new Set<string>();
  for (const b of blocks) {
    if (b.type !== 'character' || !b.character || spokenKeys.has(nameKey(b.character))) continue;
    spokenKeys.add(nameKey(b.character));
    spoken.push(b.character);
  }
  const silent = cast.map(m => m.name).filter(n => !spokenKeys.has(nameKey(n)));

  if (order === 'cast') {
    const formOf       = new Map(spoken.map(n => [nameKey(n), n]));
    const declaredKeys = new Set(cast.map(m => nameKey(m.name)));
    return [
      ...cast.map(m => formOf.get(nameKey(m.name)) ?? m.name),
      ...spoken.filter(n => !declaredKeys.has(nameKey(n))),
    ];
  }
  if (order === 'lines') {
    const counts = countCharacterLines(raw);
    return [...[...spoken].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)), ...silent];
  }
  return [...spoken, ...silent];
}

/** `author` : propriété `auteur:` de la pièce, placée sous le titre. */
export function buildScript(source: string, cast: CastMember[], options: Omit<ExportOptions, 'layout'>, author = ''): ScriptItem[] {
  // Les notes de l'auteur (`%% … %%`, encadrés) ne sont jamais exportées.
  const raw    = stripNotes(source);
  const blocks = parseDocument(raw);
  const typo   = options.frenchTypography ? frenchTypography : (s: string) => s;

  const descriptions = new Map(cast.filter(m => m.description).map(m => [nameKey(m.name), m.description]));
  const characters   = options.includeCharacterList
    ? characterList(blocks, raw, cast, options.characterListOrder)
    : [];
  const sceneCasts   = options.includeSceneCast ? buildSceneCasts(blocks) : null;

  const items: ScriptItem[] = [];
  const plain = (kind: PlainKind, text: string) => items.push({ kind, text: typo(text) });
  let charListInserted = false;
  const pushCharacterList = () => {
    plain('charListHeading', 'Personnages');
    for (const name of characters) {
      const description = descriptions.get(nameKey(name));
      plain('charListItem', description ? `${name}, ${description}` : name);
    }
  };
  // Lignes de la réplique en cours : une ligne de vers par retour à la ligne, dans un seul paragraphe.
  let dialogue: string[] | null = null;

  const flushDialogue = () => {
    const lines = (dialogue ?? []).filter(Boolean);
    if (lines.length > 0) items.push({ kind: 'dialogue', lines: lines.map(typo) });
    dialogue = null;
  };

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'continuation') {
      (dialogue ??= []).push(b.text);
      continue;
    }
    flushDialogue();

    switch (b.type) {
      case 'title':
        plain('title', b.text);
        if (author.trim()) plain('author', author.trim());
        if (characters.length > 0 && !charListInserted) {
          pushCharacterList();
          charListInserted = true;
        }
        break;
      case 'act':
        plain('act', b.text);
        break;
      case 'scene': {
        plain('scene', b.text);
        const present = sceneCasts?.get(i);
        if (present && present.length > 0) plain('sceneCast', present.join(', '));
        break;
      }
      case 'character':
        plain('character', b.character ?? '');
        dialogue = [b.dialogue ?? ''];
        break;
      case 'stage':
        plain('stage', b.text.trim());
        break;
      case 'text':
        items.push({ kind: 'text', text: typo(b.text) });
        break;
    }
  }
  flushDialogue();
  if (options.role) return roleScript(items, options.role, descriptions.get(nameKey(options.role)) ?? '');
  // Pièce sans titre « # » : la liste demandée ouvre le document.
  if (characters.length > 0 && !charListInserted) {
    const body = items.splice(0);
    pushCharacterList();
    items.push(...body);
  }
  return items;
}

/** Ce qu'un comédien entend avant de parler : les derniers mots suffisent, sans les didascalies. */
const CUE_WORDS = 8;

/** Les vers cités restent séparés par « / », comme dans une citation. */
function cueText(lines: string[]): string {
  const verses = lines.map(l => l.replace(/\*[^*]+\*/g, ' ').split(/\s+/).filter(Boolean)).filter(w => w.length > 0);
  const kept: string[][] = [];
  let count = 0;
  for (let i = verses.length - 1; i >= 0 && count < CUE_WORDS; i--) {
    const take = verses[i].slice(-(CUE_WORDS - count));
    kept.unshift(take);
    count += take.length;
  }
  const total = verses.reduce((n, w) => n + w.length, 0);
  const text  = kept.map(w => w.join(' ')).join(' / ');
  return total > count ? `… ${text}` : text;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Le texte d'un rôle, tiré de la pièce mise en forme : titre, actes et scènes où il parle, ses répliques précédées
 * de leur réplique d'appel, les didascalies qui suivent ses répliques ou le nomment.
 */
export function roleScript(items: ScriptItem[], role: string, description: string): ScriptItem[] {
  const out: ScriptItem[] = [];
  const isRole   = (name: string) => nameKey(name) === nameKey(role);
  const namesRole = new RegExp(`(^|[^\\p{L}])${escapeRegExp(role)}(?![\\p{L}])`, 'iu');
  let headings: ScriptItem[] = [];
  let speaker: string | null = null;
  let previous: { name: string; lines: string[] } | null = null;
  let titled = false;

  const open = () => { out.push(...headings); headings = []; };
  const heading = () => {
    if (titled) return;
    out.push({ kind: 'charListHeading', text: 'Texte du rôle' }, { kind: 'charListItem', text: description ? `${role}, ${description}` : role });
    titled = true;
  };

  items.forEach((item, i) => {
    switch (item.kind) {
      case 'title':
        out.push(item);
        if (items[i + 1]?.kind !== 'author') heading();
        break;
      case 'author':
        out.push(item);
        heading();
        break;
      case 'act':
        headings = [item];
        speaker = null; previous = null;
        break;
      case 'scene':
        headings = [...headings.filter(h => h.kind === 'act'), item];
        speaker = null; previous = null;
        break;
      case 'sceneCast':
        headings.push(item);
        break;
      case 'character':
        speaker = item.text;
        if (!isRole(item.text)) { previous = { name: item.text, lines: [] }; break; }
        heading();
        open();
        if (previous) {
          const text = cueText(previous.lines);
          if (text) out.push({ kind: 'cue', name: previous.name, text });
        }
        previous = null;
        out.push(item);
        break;
      case 'dialogue':
        if (speaker && isRole(speaker)) out.push(item);
        else previous?.lines.push(...item.lines);
        break;
      case 'stage':
        if ((speaker && isRole(speaker)) || namesRole.test(item.text)) { heading(); open(); out.push(item); }
        break;
    }
  });
  return out;
}

/** Personnages qu'on peut exporter en rôle : la distribution d'abord, puis ceux qui parlent sans y être. */
export function roleChoices(source: string, cast: CastMember[]): string[] {
  const names = cast.map(m => m.name);
  for (const b of parseDocument(stripNotes(source))) {
    if (b.type === 'character' && b.character && !names.some(n => nameKey(n) === nameKey(b.character!))) names.push(b.character);
  }
  return names;
}
