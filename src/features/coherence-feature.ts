import { COHERENCE_VIEW_TYPE, CoherenceView } from '../coherence-view';
import { activeMarkdownFile, type Feature } from './feature';
import { openPlayView } from '../ui/open-at';
import { attempt } from '../ui/notify';

/** Cohérence des personnages : parenté, liens et rapports, présence en scène, signalés sans être imposés. */
export const coherenceFeature: Feature = ({ plugin, app }) => {
  plugin.registerView(COHERENCE_VIEW_TYPE, leaf => new CoherenceView(leaf));

  plugin.addCommand({
    id: 'play-coherence',
    name: 'Cohérence de la pièce',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (!checking) attempt('Ouverture de la cohérence', () => openPlayView(app, COHERENCE_VIEW_TYPE, file));
      return true;
    },
  });
};
