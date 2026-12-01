import type { Extension } from '@codemirror/state';
import type TheatreWriterPlugin from '../main';
import { theatreDecorations } from './decorations';
import { theatreKeymap } from './keymap';

export function buildEditorExtensions(plugin: TheatreWriterPlugin): Extension[] {
  const extensions: Extension[] = [theatreKeymap(plugin)];
  if (plugin.settings.editorFormatting) extensions.push(theatreDecorations(plugin));
  return extensions;
}
