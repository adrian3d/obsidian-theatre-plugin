import {
  App, Editor, EditorPosition,
  EditorSuggest, EditorSuggestContext, EditorSuggestTriggerInfo,
  TFile,
} from 'obsidian';
import type { TheatreHost } from './host';
import { LABEL_RE } from './parser';
import { COMMON_ASIDES, COMMON_STAGES, rankStageSuggestions } from './stages';

type CastHost = Pick<TheatreHost, 'characters'>;

interface StageSuggestion {
  text: string;
  uses: number;
}

// `* ` est une puce de liste : la didascalie doit commencer par un autre caractère.
const LINE_TRIGGER_RE   = /^(\s*)\*(?!\*)([^*\s][^*]*)$/;
const INLINE_TRIGGER_RE = /\*(\([^*()]*)$/;

/** `*` en début de ligne : didascalie ; `*(` dans une réplique : didascalie en ligne. */
export class StageSuggest extends EditorSuggest<StageSuggestion> {
  private inline = false;

  constructor(app: App, private host: CastHost) {
    super(app);
    this.limit = 12;
  }

  onTrigger(cursor: EditorPosition, editor: Editor, _file: TFile | null): EditorSuggestTriggerInfo | null {
    const line   = editor.getLine(cursor.line);
    const before = line.slice(0, cursor.ch);

    const own = before.match(LINE_TRIGGER_RE);
    if (own) {
      this.inline = false;
      return { start: { line: cursor.line, ch: own[1].length }, end: cursor, query: own[2] };
    }
    const label  = line.match(LABEL_RE);
    const inline = label && cursor.ch > label[0].length ? before.match(INLINE_TRIGGER_RE) : null;
    if (inline) {
      this.inline = true;
      return { start: { line: cursor.line, ch: cursor.ch - inline[0].length }, end: cursor, query: inline[1] };
    }
    return null;
  }

  async getSuggestions(ctx: EditorSuggestContext): Promise<StageSuggestion[]> {
    if (!ctx.file) return [];
    const cast = await this.host.characters.playCast(ctx.file, ctx.editor.getValue());
    if (cast.replies === 0 && cast.cast.length === 0 && !cast.play.indexed) return [];

    const used   = this.inline ? cast.stages.asides : cast.stages.lines;
    const common = this.inline ? COMMON_ASIDES : COMMON_STAGES;
    const query  = ctx.query.trim();
    return rankStageSuggestions(used, common, query)
      .filter(text => text !== query)
      .map(text => ({ text, uses: used.get(text) ?? 0 }));
  }

  renderSuggestion(s: StageSuggestion, el: HTMLElement): void {
    el.addClass('theatre-suggest-item');
    el.createSpan({ cls: 'theatre-suggest-stage', text: s.text });
    if (s.uses > 0) el.createSpan({ cls: 'theatre-suggest-hint', text: `× ${s.uses}` });
  }

  selectSuggestion(s: StageSuggestion): void {
    if (!this.context) return;
    const { editor, start, end } = this.context;
    // Avale la fermeture ajoutée par l'appariement automatique (`*`, ou `)*` en ligne).
    const rest = editor.getLine(end.line).slice(end.ch);
    const tail = rest.match(this.inline ? /^\)?\*?/ : /^\*?/)?.[0].length ?? 0;
    // En ligne, la réplique reprend après une espace : celle qui suit déjà, sinon une ajoutée.
    const spaceAfter = this.inline && /^\s/.test(rest.slice(tail));
    const insertion  = this.inline && !spaceAfter ? `*${s.text}* ` : `*${s.text}*`;
    editor.replaceRange(insertion, start, { line: end.line, ch: end.ch + tail });
    editor.setCursor({ line: start.line, ch: start.ch + insertion.length + (spaceAfter ? 1 : 0) });
  }
}
