import type { App } from 'obsidian';
import { StructureView, STRUCTURE_VIEW_TYPE } from '../structure-view';
import { activePlayFile, type Feature } from './feature';

/**
 * Fonctionnalité du panneau latéral « Structure de la pièce » :
 * arborescence des actes et scènes, navigation clavier, suivi de la scène active.
 */
export const structureNavFeature: Feature = ({ plugin, app, host }) => {
  plugin.registerView(STRUCTURE_VIEW_TYPE, leaf => new StructureView(leaf, host));

  plugin.addCommand({
    id: 'toggle-structure',
    name: 'Structure de la pièce',
    checkCallback: (checking: boolean) => {
      const file = activePlayFile(app);
      if (!file) return false;
      if (!checking) void toggleStructureView(app);
      return true;
    },
  });

  plugin.addCommand({
    id: 'focus-structure',
    name: 'Focus sur la structure',
    hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 's' }],
    checkCallback: (checking: boolean) => {
      const file = activePlayFile(app);
      if (!file) return false;
      if (!checking) void focusStructurePanel(app);
      return true;
    },
  });

  plugin.register(() => app.workspace.detachLeavesOfType(STRUCTURE_VIEW_TYPE));
};

async function toggleStructureView(app: App): Promise<void> {
  const leaves = app.workspace.getLeavesOfType(STRUCTURE_VIEW_TYPE);
  if (leaves.length) {
    // Si le panneau est déjà ouvert, le fermer.
    app.workspace.detachLeavesOfType(STRUCTURE_VIEW_TYPE);
    return;
  }
  const leaf = app.workspace.getRightLeaf(false);
  if (!leaf) return;
  await leaf.setViewState({ type: STRUCTURE_VIEW_TYPE, active: true });
  app.workspace.revealLeaf(leaf);
  const view = leaf.view;
  if (view instanceof StructureView) await view.refresh();
}

/** Donne le focus au panneau Structure, en l'ouvrant s'il n'est pas ouvert. */
async function focusStructurePanel(app: App): Promise<void> {
  let leaves = app.workspace.getLeavesOfType(STRUCTURE_VIEW_TYPE);
  if (leaves.length === 0) {
    await toggleStructureView(app);
    leaves = app.workspace.getLeavesOfType(STRUCTURE_VIEW_TYPE);
  }
  if (leaves.length > 0) {
    const view = leaves[0].view;
    if (view instanceof StructureView) view.focusPanel();
    app.workspace.revealLeaf(leaves[0]);
  }
}
