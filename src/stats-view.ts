import { ItemView, WorkspaceLeaf } from 'obsidian';
import { createApp, type App as VueApp } from 'vue';
import type TheatreWriterPlugin from './main';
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
    this.vueApp = createApp(StatsPanel, { app: this.app });
    this.vm = this.vueApp.mount(root) as unknown as { refresh: () => Promise<void> };
  }

  /** Déclenché par main.ts sur changement de fichier actif. */
  async refresh(): Promise<void> {
    await this.vm?.refresh();
  }

  async onClose(): Promise<void> {
    this.vueApp?.unmount();
    this.vueApp = null;
    this.vm = null;
    (this.containerEl.children[1] as HTMLElement)?.empty();
  }
}
