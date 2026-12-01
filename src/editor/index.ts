import type { Extension } from '@codemirror/state';
import { ViewPlugin, type ViewUpdate } from '@codemirror/view';
import type TheatreWriterPlugin from '../main';
import { theatreDecorations } from './decorations';
import { theatreKeymap } from './keymap';
import { frenchQuotes } from './quotes';
import { characterSheetClick } from './sheet-click';

function editorActivity(plugin: TheatreWriterPlugin): Extension {
  return ViewPlugin.define(() => ({
    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.focusChanged) plugin.statusBar?.request();
    },
  }));
}

export function buildEditorExtensions(plugin: TheatreWriterPlugin): Extension[] {
  const s = plugin.settings;
  const extensions: Extension[] = [theatreKeymap(plugin), editorActivity(plugin), characterSheetClick(plugin)];
  if (s.editorFormatting || s.lint) extensions.push(theatreDecorations(plugin));
  if (s.frenchQuotes)               extensions.push(frenchQuotes(plugin));
  return extensions;
}
