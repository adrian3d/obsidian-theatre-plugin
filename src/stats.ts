import { parseDocument } from './parser';

export interface CharacterStats {
  replies: number;
  words: number;
}

export function countWords(text: string): number {
  const spoken = text.replace(/\*\*/g, '').replace(/\*[^*]+\*/g, ' ');
  return spoken.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

export function characterStats(content: string): Map<string, CharacterStats> {
  const stats = new Map<string, CharacterStats>();
  let current: CharacterStats | null = null;

  for (const b of parseDocument(content)) {
    if (b.type === 'character' && b.character) {
      current = stats.get(b.character) ?? { replies: 0, words: 0 };
      stats.set(b.character, current);
      current.replies++;
      current.words += countWords(b.dialogue ?? '');
    } else if (b.type === 'continuation' && current) {
      current.words += countWords(b.text);
    } else if (b.type !== 'stage') {
      current = null;
    }
  }
  return stats;
}

export function totals(stats: Map<string, CharacterStats>): CharacterStats {
  let replies = 0, words = 0;
  for (const s of stats.values()) { replies += s.replies; words += s.words; }
  return { replies, words };
}
