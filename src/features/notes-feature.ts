import type { App, Editor, TFile } from 'obsidian';
import { insertNote } from '../editor-commands';
import { NOTES_VIEW_TYPE, NotesView } from '../notes-view';
import { activeMarkdownFile, type Feature } from './feature';

/** Notes de l'auteur dans le texte, jamais exportées : insertion et panneau qui les rassemble. */
export const notesFeature: Feature = ({ plugin, app }) => {
  plugin.registerView(NOTES_VIEW_TYPE, leaf => new NotesView(leaf));

  plugin.addCommand({
    id: 'insert-note',
    name: 'Insérer une note (non exportée)',
    editorCallback: (editor: Editor) => insertNote(editor),
  });

  plugin.addCommand({
    id: 'play-notes',
    name: 'Notes de la pièce',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (!checking) void openNotes(app, file);
      return true;
    },
  });
};

async function openNotes(app: App, file: TFile): Promise<void> {
  await app.workspace.getLeaf('tab').setViewState({ type: NOTES_VIEW_TYPE, active: true, state: { file: file.path } });
}
