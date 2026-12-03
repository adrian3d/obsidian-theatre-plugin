import { CASTING_VIEW_TYPE, CastingView } from '../casting-view';
import { isCastingPage } from '../casting-query';
import { activePlayFile, type Feature } from './feature';
import { attempt } from '../ui/notify';
import { openPlayView } from '../ui/open-at';

/** Répartition des rôles entre comédiens : présence de chacun scène par scène, conflits et statistiques. */
export const castingFeature: Feature = ({ plugin, app, host }) => {
  plugin.registerView(CASTING_VIEW_TYPE, leaf => new CastingView(leaf, host));

  plugin.addCommand({
    id: 'role-casting',
    name: 'Répartition des rôles',
    checkCallback: (checking: boolean) => {
      const file = activePlayFile(app);
      if (!file) return false;
      if (!checking) {
        const state = isCastingPage(app, file) ? { page: file.path } : {};
        attempt('Ouverture de « Répartition des rôles »', () => openPlayView(app, CASTING_VIEW_TYPE, file, state));
      }
      return true;
    },
  });
};
