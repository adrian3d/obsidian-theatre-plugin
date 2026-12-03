import { debounce, type App } from 'obsidian';
import { PlayReaderView, READER_VIEW_TYPE } from '../reader-view';
import { PresenceView, PRESENCE_VIEW_TYPE } from '../presence-view';
import { STATS_VIEW_TYPE, TheatreStatsView } from '../stats-view';
import { isCastingPage } from '../casting-query';
import { activePlayFile, type Feature } from './feature';
import { openPlayView } from '../ui/open-at';
import { attempt } from '../ui/notify';

/** Les statistiques suivent la frappe sans la ralentir. */
const STATS_TYPING_DELAY = 800;

/** Vues de la pièce : statistiques (panneau latéral), relecture et tableau de présence (onglets). */
export const viewFeature: Feature = ({ plugin, app, host }) => {
  plugin.registerView(STATS_VIEW_TYPE, leaf => new TheatreStatsView(leaf, host));
  plugin.registerView(READER_VIEW_TYPE, leaf => new PlayReaderView(leaf));
  plugin.registerView(PRESENCE_VIEW_TYPE, leaf => new PresenceView(leaf, host));

  for (const [id, name, type] of [
    ['read-play', 'Relecture de la pièce', READER_VIEW_TYPE],
    ['presence-table', 'Tableau de présence', PRESENCE_VIEW_TYPE],
  ] as const) {
    plugin.addCommand({
      id,
      name,
      checkCallback: (checking: boolean) => {
        const file = activePlayFile(app);
        if (!file) return false;
        if (!checking) attempt(`Ouverture de « ${name} »`, () => openPlayView(app, type, file));
        return true;
      },
    });
  }

  plugin.addCommand({
    id: 'show-stats',
    name: 'Statistiques',
    callback: () => void activateStatsView(app),
  });
  plugin.addRibbonIcon('scroll-text', 'Statistiques', () => void activateStatsView(app));

  const refreshStatsSoon = debounce(() => void refreshStatsViews(app), STATS_TYPING_DELAY, true);
  plugin.registerEvent(app.workspace.on('active-leaf-change', () => {
    void refreshStatsViews(app);
    host.statusBar?.request();
  }));
  plugin.registerEvent(app.workspace.on('editor-change', () => refreshStatsSoon()));
  plugin.registerEvent(app.metadataCache.on('changed', file => { if (isCastingPage(app, file)) refreshStatsSoon(); }));
  plugin.register(() => app.workspace.detachLeavesOfType(STATS_VIEW_TYPE));
};

function statsViews(app: App): TheatreStatsView[] {
  return app.workspace.getLeavesOfType(STATS_VIEW_TYPE)
    .map(leaf => leaf.view)
    .filter((view): view is TheatreStatsView => view instanceof TheatreStatsView);
}

async function refreshStatsViews(app: App): Promise<void> {
  for (const view of statsViews(app)) await view.refresh();
}

async function activateStatsView(app: App): Promise<void> {
  const leaves = app.workspace.getLeavesOfType(STATS_VIEW_TYPE);
  if (leaves.length) {
    app.workspace.revealLeaf(leaves[0]);
    if (leaves[0].view instanceof TheatreStatsView) await leaves[0].view.refresh();
    return;
  }
  const leaf = app.workspace.getRightLeaf(false);
  if (!leaf) return;
  await leaf.setViewState({ type: STATS_VIEW_TYPE, active: true });
  app.workspace.revealLeaf(leaf);
}
