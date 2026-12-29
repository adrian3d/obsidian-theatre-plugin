import type { Editor } from 'obsidian';
import { insertNote } from '../editor-commands';
import { NOTES_VIEW_TYPE, NotesView } from '../notes-view';
import { activePlayFile, type Feature } from './feature';
import { openPlayView } from '../ui/open-at';
import { attempt } from '../ui/notify';

/** Notes de l'auteur dans le texte, jamais exportées : insertion et panneau qui les rassemble. */
export const notesFeature: Feature = ({ plugin, app }) => {
  plugin.registerView(NOTES_VIEW_TYPE, leaf => new NotesView(leaf));

  plugin.addCommand({
    id: 'insert-note',
    name: 'Insérer une note (non exportée)',
    hotkeys: [{ modifiers: ['Mod', 'Alt'], key: 'n' }],
    editorCallback: (editor: Editor) => insertNote(editor),
  });

  plugin.addCommand({
    id: 'play-notes',
    name: 'Notes de la pièce',
    checkCallback: (checking: boolean) => {
      const file = activePlayFile(app);
      if (!file) return false;
      if (!checking) attempt('Ouverture des notes', () => openPlayView(app, NOTES_VIEW_TYPE, file));
      return true;
    },
  });
};
