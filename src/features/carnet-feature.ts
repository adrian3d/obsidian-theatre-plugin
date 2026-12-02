import { openCarnet, openDistribution, openRelationsPage } from '../carnet';
import { NewCarnetSheetModal } from '../modals/new-carnet-sheet-modal';
import { activeMarkdownFile, corePluginEnabled, type Feature } from './feature';

/** Carnet de la pièce : fiches de travail (lieux, accessoires, thèmes…), jamais exportées. */
export const carnetFeature: Feature = ({ plugin, app }) => {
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

