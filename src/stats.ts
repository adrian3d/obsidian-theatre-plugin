import { ACT_RE, SCENE_RE, TITLE_RE, frontmatterLineCount, parseDocument } from './parser';
import { stripNotes } from './notes';
import type { Block } from './types';

export interface CharacterStats {
  replies: number;
  words: number;
}

export interface SceneSpan {
  title: string | null;
  from: number;
  to: number;
}

export interface StatsRow {
  name: string;
  count: number;
  pct: number;
  width: number;
  words: number;
  duration: string;
}

/** Temps de parole d'un groupe ; `group` null : les personnages sans groupe. */
export interface GroupStatsRow {
  group:    string | null;
  hue:      number | null;
  words:    number;
  pct:      number;
  width:    number;
  duration: string;
}

/** Temps de parole d'un comédien selon une répartition des rôles ; `actor` null : les rôles sans comédien. */
export interface ActorStatsRow {
  actor:    string | null;
  roles:    string[];
  replies:  number;
  words:    number;
  pct:      number;
  width:    number;
  duration: string;
}

export interface CastingStats {
  pages:  { path: string; name: string }[];
  page:   string;
  actors: ActorStatsRow[];
}

export interface WritingData {
  today: number;
  goal: number;
  days: { day: string; label: string; words: number; height: number }[];
}

export interface StatsData {
  writing?: WritingData;
  message?: string;
  sourceLabel?: string;
  rows: StatsRow[];
  /** Vide quand aucune fiche de la pièce n'a de groupe. */
  groups?: GroupStatsRow[];
  /** Absent tant que la pièce n'a pas de répartition des rôles. */
  casting?: CastingStats;
  replies: number;
  words: number;
  duration: string;
}

export function countWords(text: string): number {
  const spoken = text.replace(/\*\*/g, '').replace(/\*[^*]+\*/g, ' ');
  return spoken.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

/** Les notes de l'auteur ne comptent ni comme répliques ni comme mots prononcés. */
export function characterStats(source: string): Map<string, CharacterStats> {
  return characterStatsFromBlocks(parseDocument(stripNotes(source)));
}

/** Variante pour les requêtes qui partagent déjà les blocs d'une scène. */
export function characterStatsFromBlocks(blocks: Block[]): Map<string, CharacterStats> {
  const stats = new Map<string, CharacterStats>();
  let current: CharacterStats | null = null;

  for (const b of blocks) {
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

export function formatDuration(words: number, wordsPerMinute: number): string {
  const minutes = Math.round(words / Math.max(1, wordsPerMinute));
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

/** Scène contenant la ligne `line` : du titre `###` précédent jusqu'au titre suivant. */
export function sceneAt(lines: string[], line: number): SceneSpan {
  const start = frontmatterLineCount(lines);
  let from = start, title: string | null = null;

  for (let i = Math.min(line, lines.length - 1); i >= start; i--) {
    const t = lines[i].trim();
    const scene = t.match(SCENE_RE);
    if (scene) { title = scene[1]; from = i; break; }
    if (ACT_RE.test(t) || TITLE_RE.test(t)) { from = i + 1; break; }
  }

  // Une scène commence à son titre, qu'il ne faut pas prendre pour sa fin ; après un acte, le passage part de `from`.
  const searchFrom = title !== null ? from + 1 : from;
  let to = lines.length;
  for (let i = Math.max(searchFrom, line + 1); i < lines.length; i++) {
    if (/^#{1,3}\s/.test(lines[i].trim())) { to = i; break; }
  }
  return { title, from, to };
}
