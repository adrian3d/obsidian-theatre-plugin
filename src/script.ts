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
}

export type PlainKind =
  | 'title' | 'charListHeading' | 'charListItem' | 'act' | 'scene' | 'sceneCast' | 'character' | 'stage';

/**
 * La pièce mise en page, indépendamment du format de sortie. `dialogue` et `text` gardent
 * leur *italique* et leur **gras** Markdown, que chaque format traduit à sa façon.
 */
export type ScriptItem =
  | { kind: PlainKind; text: string }
  | { kind: 'dialogue'; lines: string[] }
  | { kind: 'text'; text: string };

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

export function buildScript(source: string, cast: CastMember[], options: Omit<ExportOptions, 'layout'>): ScriptItem[] {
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
  // Pièce sans titre « # » : la liste demandée ouvre le document.
  if (characters.length > 0 && !charListInserted) {
    const body = items.splice(0);
    pushCharacterList();
    items.push(...body);
  }
  return items;
}
