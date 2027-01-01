import type { App, TFile } from 'obsidian';
import { playTitle, resolvePlayFrom, type PlayInfo } from './assembler';
import { nameKey } from './cast';
import { actorTotals, readCasting } from './casting';
import { castingPages, isCastingPage } from './casting-query';
import { playGroupHues } from './character-hues';
import { groupBlocks, groupKey, hasGroups } from './groups';
import { playSheets, sheetGroups } from './play-sheets';
import { characterStats, formatDuration, totals, type CastingStats, type CharacterStats, type GroupStatsRow, type StatsData, type WritingData } from './stats';
import type { TheatreSettings } from './types';
import { lastDays } from './writing-log';
import { createPlaySnapshot } from './play-snapshot';

type StatsSettings = Pick<TheatreSettings, 'wordsPerMinute' | 'dailyWordGoal' | 'writingLog' | 'characterColors'>;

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
async function statsSource(app: App, file: TFile): Promise<{ play: PlayInfo; content: string; label: string }> {
  const play = resolvePlayFrom(app, file);
  const snapshot = await createPlaySnapshot(app, play);
  const texts = play.files.map(f => snapshot.read(f));
  const label = play.root ? await playTitle(app, play.root) : play.files[0]?.basename ?? file.basename;
  return { play, content: texts.join('\n\n'), label };
}

/** Temps de parole de chaque groupe, du plus bavard au plus discret ; les personnages sans groupe à la fin. */
function groupStats(app: App, play: PlayInfo, stats: [string, CharacterStats][], settings: StatsSettings): GroupStatsRow[] {
  const sheets  = playSheets(app, play);
  const groupOf = sheetGroups(sheets);
  const blocks  = groupBlocks(stats, ([name]) => groupOf.get(nameKey(name)) ?? null);
  if (!hasGroups(blocks)) return [];
  const hues  = playGroupHues(app, play, sheets).groups;
  const total = stats.reduce((n, [, s]) => n + s.words, 0) || 1;
  const rows  = blocks.filter(b => b.items.length).map(b => ({ group: b.group, words: b.items.reduce((n, [, s]) => n + s.words, 0) }));
  const max   = Math.max(1, ...rows.map(r => r.words));
  return rows
    .sort((a, b) => Number(a.group === null) - Number(b.group === null) || b.words - a.words)
    .map(r => ({
      ...r,
      hue:      settings.characterColors && r.group !== null ? hues.get(groupKey(r.group)) ?? null : null,
      pct:      Math.round((r.words / total) * 100),
      width:    Math.round((r.words / max) * 100),
      duration: formatDuration(r.words, settings.wordsPerMinute),
    }));
}

/** Temps de parole par comédien selon l'hypothèse choisie, sinon la première ; rien sans page de répartition. */
function castingStats(app: App, play: PlayInfo, stats: [string, CharacterStats][], settings: StatsSettings, pagePath: string | null): CastingStats | undefined {
  const pages = castingPages(app, play);
  const page  = pages.find(p => p.path === pagePath) ?? pages[0];
  if (!page) return undefined;
  const actors = actorTotals(stats, readCasting(app.metadataCache.getFileCache(page)?.frontmatter));
  const total  = actors.reduce((n, a) => n + a.words, 0) || 1;
  const max    = Math.max(1, ...actors.map(a => a.words));
  return {
    pages:  pages.map(p => ({ path: p.path, name: p.basename })),
    page:   page.path,
    actors: actors.map(a => ({
      ...a,
      pct:      Math.round((a.words / total) * 100),
      width:    Math.round((a.words / max) * 100),
      duration: formatDuration(a.words, settings.wordsPerMinute),
    })),
  };
}

/** `castingPage` : l'hypothèse choisie dans le panneau ; une page de répartition active l'emporte. */
export async function loadStats(app: App, file: TFile | null, settings: StatsSettings, today: number, castingPage: string | null = null): Promise<StatsData> {
  const writing = writingData(settings, today);
  const empty: StatsData = { rows: [], replies: 0, words: 0, duration: '', writing };
  if (!file || file.extension !== 'md') return { ...empty, message: 'Ouvrez un fichier de pièce.' };

  const { play, content, label } = await statsSource(app, file);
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
    groups:   groupStats(app, play, stats, settings),
    casting:  castingStats(app, play, stats, settings, isCastingPage(app, file) ? file.path : castingPage),
    replies:  sum.replies,
    words:    sum.words,
    duration: formatDuration(sum.words, wpm),
  };
}
