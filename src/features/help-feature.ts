import { ShortcutsModal } from '../modals/shortcuts-modal';
import type { Feature } from './feature';

export const helpFeature: Feature = ({ plugin, app }) => {
  plugin.addCommand({
    id: 'show-shortcuts',
    name: 'Raccourcis',
    callback: () => new ShortcutsModal(app, plugin.manifest).open(),
  });
};
