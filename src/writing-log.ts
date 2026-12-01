import { frontmatterLineCount } from './parser';

export interface DayCount {
  day: string;
  label: string;
  words: number;
}

const KEEP_DAYS = 400;

/** Tous les mots du texte (répliques, didascalies, titres), hors frontmatter et balisage. */
export function countAllWords(content: string): number {
  const lines = content.split('\n');
  const body  = lines.slice(frontmatterLineCount(lines)).join('\n');
  return body.replace(/[*#>_`~=|[\]]/g, ' ').match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

export function dayKey(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function lastDays(log: Record<string, number>, n: number, today = new Date()): DayCount[] {
  const days: DayCount[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    days.push({
      day:   dayKey(d),
      label: d.toLocaleDateString('fr-FR', { weekday: 'short' }),
      words: log[dayKey(d)] ?? 0,
    });
  }
  return days;
}

export function pruneLog(log: Record<string, number>, today = new Date()): Record<string, number> {
  const oldest = dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - KEEP_DAYS));
  return Object.fromEntries(Object.entries(log).filter(([day]) => day >= oldest));
}

/**
 * Mots écrits jour par jour, en net : une suppression se décompte. La première lecture
 * d'un fichier dans la session sert de point de départ et ne compte pas.
 */
export class WritingTracker {
  private seen = new Map<string, number>();

  constructor(private log: () => Record<string, number>, private changed: () => void) {}

  observe(path: string, content: string, now = new Date()): void {
    const words    = countAllWords(content);
    const previous = this.seen.get(path);
    this.seen.set(path, words);
    if (previous === undefined || previous === words) return;
    const log = this.log();
    const day = dayKey(now);
    log[day] = (log[day] ?? 0) + words - previous;
    this.changed();
  }

  today(now = new Date()): number {
    return this.log()[dayKey(now)] ?? 0;
  }
}
