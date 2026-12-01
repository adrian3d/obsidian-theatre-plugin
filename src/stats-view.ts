import { ItemView, WorkspaceLeaf } from 'obsidian';
import { createApp, type App as VueApp } from 'vue';
import type TheatreWriterPlugin from './main';
import { assemblePlay, editorContent, playTitle, resolvePlay } from './assembler';
import { characterStats, formatDuration, totals, type StatsData, type WritingData } from './stats';
import { lastDays } from './writing-log';
import StatsPanel from './components/StatsPanel.vue';

export const STATS_VIEW_TYPE = 'theatre-stats-view';

export class TheatreStatsView extends ItemView {
  plugin: TheatreWriterPlugin;
  private vueApp: VueApp | null = null;
  private vm: { refresh: () => Promise<void> } | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: TheatreWriterPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType()    { return STATS_VIEW_TYPE; }
  getDisplayText() { return 'Théâtre – Stats'; }
  getIcon()        { return 'bar-chart-2'; }

  async onOpen(): Promise<void> {
    const root = this.containerEl.children[1] as HTMLElement;
    root.empty();
    this.vueApp = createApp(StatsPanel, { load: () => this.loadStats() });
    this.vm = this.vueApp.mount(root) as unknown as { refresh: () => Promise<void> };
  }

  /** Déclenché par main.ts sur changement de fichier actif et pendant la frappe. */
  async refresh(): Promise<void> {
    await this.vm?.refresh();
  }

  async onClose(): Promise<void> {
    this.vueApp?.unmount();
    this.vueApp = null;
    this.vm = null;
    (this.containerEl.children[1] as HTMLElement)?.empty();
  }

  private writingData(): WritingData {
    const { dailyWordGoal: goal, writingLog } = this.plugin.settings;
    const days = lastDays(writingLog, 7);
    const top  = Math.max(goal, ...days.map(d => d.words), 1);
    return {
      today: this.plugin.writing.today(),
      goal,
      days:  days.map(d => ({ ...d, height: Math.round((Math.max(0, d.words) / top) * 100) })),
    };
  }

  private async loadStats(): Promise<StatsData> {
    const empty: StatsData = { rows: [], replies: 0, words: 0, duration: '', writing: this.writingData() };
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== 'md') return { ...empty, message: 'Ouvrez un fichier de pièce.' };

    const root    = resolvePlay(this.app, file).root;
    const whole   = file.name === 'index.md' && root !== null;
    const content = whole ? await assemblePlay(this.app, root) : editorContent(this.app, file) ?? await this.app.vault.cachedRead(file);
    const label   = whole ? `📖 ${await playTitle(this.app, root)}` : `📄 ${file.basename}`;

    const stats = [...characterStats(content)].sort((a, b) => b[1].replies - a[1].replies);
    if (stats.length === 0) {
      return { ...empty, sourceLabel: label, message: 'Aucune réplique trouvée. Utilisez **NOM :** pour marquer les répliques.' };
    }

    const wpm = this.plugin.settings.wordsPerMinute;
    const sum = totals(new Map(stats));
    const max = stats[0][1].replies;
    return {
      writing:     this.writingData(),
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
}
