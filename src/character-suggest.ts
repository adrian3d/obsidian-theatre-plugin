import {
  App, Editor, EditorPosition,
  EditorSuggest, EditorSuggestContext, EditorSuggestTriggerInfo,
  TFile,
} from 'obsidian';
import type TheatreWriterPlugin from './main';

export class CharacterSuggest extends EditorSuggest<string> {
  private plugin: TheatreWriterPlugin;

  constructor(app: App, plugin: TheatreWriterPlugin) {
    super(app);
    this.plugin = plugin;
  }

  onTrigger(cursor: EditorPosition, editor: Editor, file: TFile | null): EditorSuggestTriggerInfo | null {
    const line   = editor.getLine(cursor.line);
    const before = line.slice(0, cursor.ch);
    // Trigger after opening ** at the start of a line
    const match  = before.match(/^\*\*([A-Za-zÀ-ÿ\s\-']*)$/);
    if (!match) return null;
    return {
      start: { line: cursor.line, ch: 2 },
      end:   cursor,
      query: match[1],
    };
  }

  getSuggestions(ctx: EditorSuggestContext): string[] {
    const q    = ctx.query.toUpperCase();
    const file = this.app.workspace.getActiveFile();
    return this.plugin.getAllCharacters(file).filter(c => c.toUpperCase().startsWith(q));
  }

  renderSuggestion(value: string, el: HTMLElement): void {
    el.addClass('theatre-suggest-item');
    el.createEl('span', { text: value });
  }

  selectSuggestion(value: string): void {
    if (!this.context) return;
    const { editor, start } = this.context;
    const insertion = `${value} :** `;
    editor.replaceRange(insertion, start, this.context.end);
    // Positionne le curseur à la fin du texte inséré (après "NOM :** ")
    editor.setCursor({ line: start.line, ch: start.ch + insertion.length });
  }
}
