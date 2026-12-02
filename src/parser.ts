import type { Block, BlockType } from './types';

export const TITLE_RE     = /^#\s+(.+)$/;
export const ACT_RE       = /^##\s+(.+)$/;
export const SCENE_RE     = /^###\s+(.+)$/;
export const CHARACTER_RE = /^\*\*([^*:]+?)\s*:\*\*\s*(.*)$/;
export const STAGE_RE     = /^\*([^*]+)\*$/;
export const LABEL_RE     = /^(\s*)\*\*([^*:]+?)\s*:\*\*/;
export const NAME_LABEL_RE = /^([^*:]+?)\s*:$/;
const RULE_RE             = /^(?:-{3,}|\*{3,}|_{3,})$/;
// Syntaxes qui ouvrent un nouveau bloc Markdown : une telle ligne ne prolonge jamais une réplique.
const BLOCK_SYNTAX_RE     = /^(?:#{1,6}\s|>|[-*+]\s|\d+[.)]\s|\||%%|<!--|```|~~~)/;

export type LineKind = BlockType;

export function classifyLine(line: string, inReplique: boolean): LineKind {
  const t = line.trim();
  if (!t)                   return 'empty';
  if (TITLE_RE.test(t))     return 'title';
  if (ACT_RE.test(t))       return 'act';
  if (SCENE_RE.test(t))     return 'scene';
  if (CHARACTER_RE.test(t)) return 'character';
  if (STAGE_RE.test(t))     return 'stage';
  if (RULE_RE.test(t))      return 'rule';
  if (inReplique && !BLOCK_SYNTAX_RE.test(t)) return 'continuation';
  return 'text';
}

/** Une didascalie collée à une réplique (sans ligne vide) n'interrompt pas la réplique. */
export function continuesReplique(kind: LineKind, inReplique: boolean): boolean {
  return kind === 'character' || kind === 'continuation' || (kind === 'stage' && inReplique);
}

export function frontmatterLineCount(lines: string[]): number {
  if (lines[0]?.trim() !== '---') return 0;
  for (let i = 1; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t === '---' || t === '...') return i + 1;
  }
  return 0;
}

export function splitFrontmatter(content: string): { frontmatter: string; body: string } {
  const lines = content.split('\n');
  const n     = frontmatterLineCount(lines);
  return { frontmatter: lines.slice(0, n).join('\n'), body: lines.slice(n).join('\n') };
}

export function parseDocument(content: string): Block[] {
  const lines  = content.split('\n');
  const blocks: Block[] = [];
  let inReplique = false;

  for (let i = frontmatterLineCount(lines); i < lines.length; i++) {
    const raw  = lines[i];
    const t    = raw.trim();
    const kind = classifyLine(raw, inReplique);
    inReplique = continuesReplique(kind, inReplique);

    switch (kind) {
      case 'title':  blocks.push({ type: kind, raw, text: t.match(TITLE_RE)![1] }); break;
      case 'act':    blocks.push({ type: kind, raw, text: t.match(ACT_RE)![1] });   break;
      case 'scene':  blocks.push({ type: kind, raw, text: t.match(SCENE_RE)![1] }); break;
      case 'stage':  blocks.push({ type: kind, raw, text: t.match(STAGE_RE)![1] }); break;
      case 'character': {
        const m = t.match(CHARACTER_RE)!;
        blocks.push({ type: kind, raw, text: t, character: m[1].trim(), dialogue: m[2].trim() });
        break;
      }
      case 'continuation':
      case 'text':   blocks.push({ type: kind, raw, text: t });  break;
      default:       blocks.push({ type: kind, raw, text: '' }); break;
    }
  }
  return blocks;
}

export function extractCharacters(content: string): string[] {
  const chars = new Set<string>();
  for (const b of parseDocument(content)) {
    if (b.type === 'character' && b.character) chars.add(b.character);
  }
  // Ordre alphabétique français ; à égalité sans casse ni accents, les capitales d'abord (ordre stable).
  return [...chars].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0));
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
