import { Prec, type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type TheatreWriterPlugin from '../main';
import { frontmatterEnd, isTheatreDoc } from './context';

const NBSP = String.fromCharCode(0xa0);

/** `"` devient « ou » selon qu'un guillemet est déjà ouvert sur la ligne. */
export function frenchQuotes(plugin: TheatreWriterPlugin): Extension {
  return Prec.highest(EditorView.inputHandler.of((view, from, to, text) => {
    if (text !== '"') return false;
    const { state } = view;
    const line = state.doc.lineAt(from);
    if (line.number <= frontmatterEnd(state.doc)) return false;
    if (!isTheatreDoc(plugin.app, state)) return false;

    let start = from;
    let insert: string;
    if (from !== to) {
      insert = `«${NBSP}${state.sliceDoc(from, to).trim()}${NBSP}»`;
    } else {
      const before = state.sliceDoc(line.from, from);
      const open   = (before.match(/«/g)?.length ?? 0) > (before.match(/»/g)?.length ?? 0);
      if (open) {
        if (/\s$/.test(before)) start = from - 1;
        insert = `${NBSP}»`;
      } else {
        insert = `«${NBSP}`;
      }
    }
    view.dispatch({
      changes:   { from: start, to, insert },
      selection: { anchor: start + insert.length },
      userEvent: 'input.type',
    });
    return true;
  }));
}
