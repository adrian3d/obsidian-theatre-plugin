import { Prec, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import type TheatreWriterPlugin from '../main';
import { CHARACTER_RE } from '../parser';
import { isTheatreDoc, lineKinds } from './context';

/**
 * Entrée en fin de réplique ou de didascalie : ligne vide puis `**` (l'autocomplétion
 * propose le personnage suivant). Entrée sur un `**` laissé vide : sortie, comme pour
 * une liste. Maj+Entrée en fin de réplique : nouvelle ligne dans la même réplique (vers).
 */
export function theatreKeymap(plugin: TheatreWriterPlugin): Extension {
  return Prec.high(keymap.of([
    { key: 'Enter',       run: view => onEnter(plugin, view) },
    { key: 'Shift-Enter', run: view => onShiftEnter(plugin, view) },
  ]));
}

function singleCursorLine(view: EditorView) {
  const { selection, doc } = view.state;
  if (selection.ranges.length > 1 || !selection.main.empty) return null;
  return doc.lineAt(selection.main.head);
}

function insertAt(view: EditorView, pos: number, text: string): boolean {
  view.dispatch({
    changes:        { from: pos, insert: text },
    selection:      { anchor: pos + text.length },
    scrollIntoView: true,
    userEvent:      'input.type',
  });
  return true;
}

function onEnter(plugin: TheatreWriterPlugin, view: EditorView): boolean {
  const line = singleCursorLine(view);
  if (!line) return false;

  if (line.text.trim() === '**') {
    if (!isTheatreDoc(plugin.app, view.state)) return false;
    view.dispatch({ changes: { from: line.from, to: line.to }, selection: { anchor: line.from }, userEvent: 'delete' });
    return true;
  }

  if (view.state.selection.main.head !== line.to) return false;
  const kind = lineKinds(view.state.doc, line.number, line.number)[0];
  if (kind !== 'character' && kind !== 'continuation' && kind !== 'stage') return false;
  if (!isTheatreDoc(plugin.app, view.state)) return false;

  // Nom seul (« **HAMLET :** ») : le texte, souvent en vers, commence à la ligne suivante.
  const nameOnly = kind === 'character' && CHARACTER_RE.exec(line.text.trim())![2] === '';
  return insertAt(view, line.to, nameOnly ? '\n' : '\n\n**');
}

function onShiftEnter(plugin: TheatreWriterPlugin, view: EditorView): boolean {
  const line = singleCursorLine(view);
  if (!line || view.state.selection.main.head !== line.to) return false;
  const kind = lineKinds(view.state.doc, line.number, line.number)[0];
  if (kind !== 'character' && kind !== 'continuation') return false;
  if (!isTheatreDoc(plugin.app, view.state)) return false;
  return insertAt(view, line.to, '\n');
}
