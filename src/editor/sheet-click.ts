import { editorInfoField } from 'obsidian';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { TheatreHost } from '../host';
import { LABEL_RE } from '../parser';
import { openCharacterSheet } from '../character-sheets';

type SheetClickHost = Pick<TheatreHost, 'app'>;

/** Ctrl/⌘+clic sur le nom d'une réplique : fiche du personnage. */
export function characterSheetClick(host: SheetClickHost): Extension {
  return EditorView.domEventHandlers({
    mousedown(event, view) {
      if (event.button !== 0 || !(event.ctrlKey || event.metaKey)) return false;
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
      if (pos === null) return false;
      const line = view.state.doc.lineAt(pos);
      const m    = line.text.match(LABEL_RE);
      if (!m || pos < line.from + m[1].length || pos > line.from + m[0].length) return false;
      const file = view.state.field(editorInfoField, false)?.file;
      if (!file) return false;
      event.preventDefault();
      void openCharacterSheet(host.app, file, m[2].trim());
      return true;
    },
  });
}
