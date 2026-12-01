import type { Extension } from '@codemirror/state';
import type TheatreWriterPlugin from '../main';
import { theatreDecorations } from './decorations';

export function buildEditorExtensions(plugin: TheatreWriterPlugin): Extension[] {
  return plugin.settings.editorFormatting ? [theatreDecorations(plugin)] : [];
}
