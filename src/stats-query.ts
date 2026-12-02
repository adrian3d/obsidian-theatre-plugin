import type { App, TFile } from 'obsidian';
import { editorContent, playTitle, resolvePlayFrom } from './assembler';
import { characterStats, formatDuration, totals, type StatsData, type WritingData } from './stats';
import type { TheatreSettings } from './types';
import { lastDays } from './writing-log';

type StatsSettings = Pick<TheatreSettings, 'wordsPerMinute' | 'dailyWordGoal' | 'writingLog'>;

export function writingData(settings: StatsSettings, today: number): WritingData {
  const goal = settings.dailyWordGoal;
  const days = lastDays(settings.writingLog, 7);
  const top  = Math.max(goal, ...days.map(d => d.words), 1);
  return {
    today,
    goal,
    days: days.map(d => ({ ...d, height: Math.round((Math.max(0, d.words) / top) * 100) })),
  };
}

/** Toute la pièce, comme les autres vues, depuis n'importe lequel de ses fichiers ; chaque fichier tel qu'il est dans l'éditeur. */
async function statsSource(app: App, file: TFile): Promise<{ content: string; label: string }> {
  const play  = resolvePlayFrom(app, file);
  const texts = await Promise.all(play.files.map(f => editorContent(app, f) ?? app.vault.cachedRead(f)));
  const label = play.root ? await playTitle(app, play.root) : play.files[0]?.basename ?? file.basename;
  return { content: texts.join('\n\n'), label };
}

export async function loadStats(app: App, file: TFile | null, settings: StatsSettings, today: number): Promise<StatsData> {
  const writing = writingData(settings, today);
  const empty: StatsData = { rows: [], replies: 0, words: 0, duration: '', writing };
  if (!file || file.extension !== 'md') return { ...empty, message: 'Ouvrez un fichier de pièce.' };

  const { content, label } = await statsSource(app, file);
  const stats = [...characterStats(content)].sort((a, b) => b[1].replies - a[1].replies);
  if (stats.length === 0) {
    return { ...empty, sourceLabel: label, message: 'Aucune réplique trouvée. Utilisez **NOM :** pour marquer les répliques.' };
  }

  const wpm = settings.wordsPerMinute;
  const sum = totals(new Map(stats));
  const max = stats[0][1].replies;
  return {
    writing,
    sourceLabel: label,
    rows: stats.map(([name, s]) => ({
      name,
      count:    s.replies,
      words:    s.words,
      pct:      Math.round((s.replies / sum.replies) * 100),
      width:    Math.round((s.replies / max) * 100),
      duration: formatDuration(s.words, wpm),
    })),
    replies:  sum.replies,
    words:    sum.words,
    duration: formatDuration(sum.words, wpm),
  };
}
