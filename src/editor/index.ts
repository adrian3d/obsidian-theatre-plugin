import type { Extension } from '@codemirror/state';
import { ViewPlugin, type ViewUpdate } from '@codemirror/view';
import type { TheatreHost } from '../host';
import { theatreDecorations } from './decorations';
import { theatreKeymap } from './keymap';
import { frenchQuotes } from './quotes';
import { characterSheetClick } from './sheet-click';

type EditorHost = Pick<TheatreHost, 'app' | 'settings' | 'characters' | 'hues' | 'editorActivity'>;

function editorActivity(host: EditorHost): Extension {
  return ViewPlugin.define(() => ({
    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.focusChanged) host.editorActivity.emit();
    },
  }));
}

export function buildEditorExtensions(host: EditorHost): Extension[] {
  const s = host.settings;
  const extensions: Extension[] = [theatreKeymap(host), editorActivity(host), characterSheetClick(host)];
  if (s.editorFormatting || s.lint) extensions.push(theatreDecorations(host));
  if (s.frenchQuotes)               extensions.push(frenchQuotes(host));
  return extensions;
}
