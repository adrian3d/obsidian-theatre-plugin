import type { WorkspaceLeaf } from 'obsidian';
import type { TheatreHost } from './host';
import { loadStats } from './stats-query';
import type { StatsData } from './stats';
import { LiveQuery } from './ui/live-query';
import { VueView } from './ui/vue-view';
import StatsPanel from './components/StatsPanel.vue';

export const STATS_VIEW_TYPE = 'theatre-stats-view';

type StatsHost = Pick<TheatreHost, 'settings' | 'writing'>;

export class TheatreStatsView extends VueView {
  private query: LiveQuery<StatsData>;
  private castingPage: string | null = null;

  constructor(leaf: WorkspaceLeaf, private host: StatsHost) {
    super(leaf);
    this.query = new LiveQuery(() =>
      loadStats(this.app, this.app.workspace.getActiveFile(), this.host.settings, this.host.writing.today(), this.castingPage));
  }

  getViewType()    { return STATS_VIEW_TYPE; }
  getDisplayText() { return 'Statistiques'; }
  getIcon()        { return 'bar-chart-2'; }

  async onOpen(): Promise<void> {
    this.show(StatsPanel, () => ({
      data:            this.query.data.value,
      onRefresh:       () => void this.refresh(),
      onSelectCasting: (path: string) => {
        this.castingPage = path;
        void this.refresh();
      },
    }));
    await this.refresh();
  }

  /** Changement de fichier actif et frappe (voir la fonctionnalité des vues). */
  refresh(): Promise<void> {
    return this.query.refresh();
  }

  async onClose(): Promise<void> {
    this.query.stop();
    await super.onClose();
  }
}
