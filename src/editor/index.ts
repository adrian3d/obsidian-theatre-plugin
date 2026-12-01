import type { Extension } from '@codemirror/state';
import { ViewPlugin, type ViewUpdate } from '@codemirror/view';
import type TheatreWriterPlugin from '../main';
import { theatreDecorations } from './decorations';
import { theatreKeymap } from './keymap';

function editorActivity(plugin: TheatreWriterPlugin): Extension {
  return ViewPlugin.define(() => ({
    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.focusChanged) plugin.statusBar?.request();
    },
  }));
}

export function buildEditorExtensions(plugin: TheatreWriterPlugin): Extension[] {
  const s = plugin.settings;
  const extensions: Extension[] = [theatreKeymap(plugin), editorActivity(plugin)];
  if (s.editorFormatting) extensions.push(theatreDecorations(plugin));
  return extensions;
}
