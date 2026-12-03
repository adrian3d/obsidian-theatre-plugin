import { MarkdownView } from 'obsidian';
import { playEntryFile } from '../assembler';
import { SceneSuggestModal, sceneTargets, stepScene } from '../navigation';
import { attempt } from '../ui/notify';
import { activePlayFile, type Feature } from './feature';

/** Scène suivante, précédente, « Aller à la scène… ». */
export const navigationFeature: Feature = ({ plugin, app }) => {
  for (const [id, name, direction] of [
    ['next-scene', 'Scène suivante', 1],
    ['previous-scene', 'Scène précédente', -1],
  ] as const) {
    plugin.addCommand({
      id,
      name,
      checkCallback: (checking: boolean) => {
        const view = app.workspace.getActiveViewOfType(MarkdownView);
        if (!view?.file) return false;
        if (!checking) void stepScene(app, view, direction);
        return true;
      },
    });
  }

  plugin.addCommand({
    id: 'go-to-scene',
    name: 'Aller à la scène…',
    checkCallback: (checking: boolean) => {
      const file = activePlayFile(app);
      if (!file) return false;
      if (checking) return true;
      const entry   = playEntryFile(app, file);
      const view    = app.workspace.getActiveViewOfType(MarkdownView);
      attempt('Liste des scènes', async () => {
        const content = view?.file?.path === entry.path ? view.editor.getValue() : await app.vault.cachedRead(entry);
        new SceneSuggestModal(app, sceneTargets(app, entry, content)).open();
      });
      return true;
    },
  });
};
