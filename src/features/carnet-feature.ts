import { Notice, TFile, debounce, type TAbstractFile } from 'obsidian';
import { openCarnet, openDistribution, openRelationsPage } from '../carnet';
import { carnetToRefresh, refreshCarnetPages } from '../carnet-sync';
import { NewCarnetSheetModal } from '../modals/new-carnet-sheet-modal';
import { activeMarkdownFile, corePluginEnabled, type Feature } from './feature';

/** Les pages du carnet suivent la pièce au calme, pas à chaque enregistrement pendant la frappe. */
const REFRESH_DELAY = 1500;

/** Carnet de la pièce : fiches de travail (lieux, accessoires, thèmes…), jamais exportées. */
export const carnetFeature: Feature = ({ plugin, app }) => {
  // Un fichier de la pièce par carnet à remettre à jour.
  const pending = new Map<string, TFile>();
  const refresh = debounce(() => {
    const files = [...pending.values()];
    pending.clear();
    for (const file of files) void refreshCarnetPages(app, file).catch(err => console.error('[Théâtre Writer] Carnet :', err));
  }, REFRESH_DELAY, true);
  const changed = (file: TAbstractFile) => {
    if (!(file instanceof TFile)) return;
    const carnet = carnetToRefresh(app, file);
    if (!carnet) return;
    pending.set(carnet, file);
    refresh();
  };
  plugin.registerEvent(app.metadataCache.on('changed', changed));
  plugin.registerEvent(app.vault.on('rename', changed));
  plugin.register(() => refresh.cancel());

  plugin.addCommand({
    id: 'new-carnet-sheet',
    name: 'Nouvelle fiche (personnage, lieu, accessoire…)…',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (!checking) new NewCarnetSheetModal(app, file).open();
      return true;
    },
  });

  plugin.addCommand({
    id: 'open-distribution',
    name: 'Distribution de la pièce (Bases)',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file || !corePluginEnabled(app, 'bases')) return false;
      if (!checking) void openDistribution(app, file);
      return true;
    },
  });

  plugin.addCommand({
    id: 'play-relations',
    name: 'Relations de la pièce',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (!checking) void openRelationsPage(app, file);
      return true;
    },
  });

  plugin.addCommand({
    id: 'refresh-carnet',
    name: 'Mettre à jour le carnet',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (!checking) {
        void refreshCarnetPages(app, file, true)
          .then(pages => new Notice(`Carnet mis à jour : ${pages.join(', ')}.`))
          .catch(err => new Notice(`Carnet non mis à jour : ${(err as Error).message}`));
      }
      return true;
    },
  });

  plugin.addCommand({
    id: 'open-carnet',
    name: 'Ouvrir le carnet de la pièce',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (!checking) void openCarnet(app, file);
      return true;
    },
  });
};

