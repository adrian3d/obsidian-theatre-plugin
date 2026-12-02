import { ShortcutsModal } from '../modals/shortcuts-modal';
import type { Feature } from './feature';

export const helpFeature: Feature = ({ plugin, app }) => {
  plugin.addCommand({
    id: 'show-shortcuts',
    name: 'Afficher les raccourcis',
    callback: () => new ShortcutsModal(app).open(),
  });
};
