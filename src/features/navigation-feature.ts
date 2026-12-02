import { MarkdownView } from 'obsidian';
import { SceneSuggestModal, sceneTargets, stepScene } from '../navigation';
import { activeMarkdownFile, type Feature } from './feature';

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
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (checking) return true;
      const view    = app.workspace.getActiveViewOfType(MarkdownView);
      const content = view?.file?.path === file.path ? view.editor.getValue() : null;
      new SceneSuggestModal(app, sceneTargets(app, file, content)).open();
      return true;
    },
  });
};
