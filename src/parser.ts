import { Block } from './types';

// Markdown étendu :
//   # Titre de la pièce
//   ## Acte I - Titre
//   ### Scène 1 - Titre
//   **NOM :** réplique
//   *didascalie*

const TITLE_RE    = /^#\s+(.+)$/;
const ACT_RE      = /^##\s+(.+)$/;
const SCENE_RE    = /^###\s+(.+)$/;
const CHARACTER_RE = /^\*\*([^*:]+?)\s*:\*\*\s*(.*)$/;
const STAGE_RE    = /^\*([^*]+)\*$/;

export function parseDocument(content: string): Block[] {
  const blocks: Block[] = [];
  for (const line of content.split('\n')) {
    const t = line.trim();

    if (!t) {
      blocks.push({ type: 'empty', raw: line, text: '' });
      continue;
    }

    let m: RegExpMatchArray | null;

    if      ((m = t.match(TITLE_RE)))     { blocks.push({ type: 'title',     raw: line, text: m[1] }); }
    else if ((m = t.match(ACT_RE)))       { blocks.push({ type: 'act',       raw: line, text: m[1] }); }
    else if ((m = t.match(SCENE_RE)))     { blocks.push({ type: 'scene',     raw: line, text: m[1] }); }
    else if ((m = t.match(CHARACTER_RE))) {
      blocks.push({
        type: 'character',
        raw: line,
        text: t,
        character: m[1].trim(),
        dialogue: m[2].trim(),
      });
    }
    else if ((m = t.match(STAGE_RE)))     { blocks.push({ type: 'stage',     raw: line, text: m[1] }); }
    else                                  { blocks.push({ type: 'text',      raw: line, text: t }); }
  }
  return blocks;
}

export function extractCharacters(content: string): string[] {
  const chars = new Set<string>();
  for (const b of parseDocument(content)) {
    if (b.type === 'character' && b.character) chars.add(b.character);
  }
  return [...chars].sort();
}

export function countCharacterLines(content: string): Map<string, number> {
  const stats = new Map<string, number>();
  for (const b of parseDocument(content)) {
    if (b.type === 'character' && b.character) {
      stats.set(b.character, (stats.get(b.character) ?? 0) + 1);
    }
  }
  return stats;
}
