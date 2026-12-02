import {
  App, Editor, EditorPosition,
  EditorSuggest, EditorSuggestContext, EditorSuggestTriggerInfo,
  TFile,
} from 'obsidian';
import type { TheatreHost } from './host';
import { fold, matchCharacters, nameKey } from './cast';

type SuggestHost = Pick<TheatreHost, 'characters' | 'settings' | 'hues'>;

interface Suggestion {
  name: string;
  description?: string;
  predicted?: boolean;
  isNew?: boolean;
}

const TRIGGER_RE = /^(\s*)\*\*([\p{L}\p{N}][\p{L}\p{N} \-'’.]*|)$/u;

export class CharacterSuggest extends EditorSuggest<Suggestion> {
  constructor(app: App, private host: SuggestHost) {
    super(app);
    this.limit = 30;
  }

  onTrigger(cursor: EditorPosition, editor: Editor, _file: TFile | null): EditorSuggestTriggerInfo | null {
    const before = editor.getLine(cursor.line).slice(0, cursor.ch);
    const m = before.match(TRIGGER_RE);
    if (!m) return null;
    return { start: { line: cursor.line, ch: m[1].length + 2 }, end: cursor, query: m[2] };
  }

  async getSuggestions(ctx: EditorSuggestContext): Promise<Suggestion[]> {
    if (!ctx.file) return [];
    const choices = await this.host.characters.choices(ctx.file, ctx.editor.getValue(), ctx.start.line);
    const query   = ctx.query.trim();
    const byName  = new Map(choices.map(c => [c.name, c]));

    const items: Suggestion[] = matchCharacters(choices.map(c => c.name), query).map(name => ({
      name,
      description: byName.get(name)!.description,
      predicted:   !query && byName.get(name)!.predicted,
    }));
    // « ophelie » désigne OPHÉLIE : sans accents, ce n'est pas un nouveau personnage.
    if (query && !choices.some(c => fold(c.name) === fold(query))) {
      items.push({ name: nameKey(query), isNew: true });
    }
    return items;
  }

  renderSuggestion(s: Suggestion, el: HTMLElement): void {
    el.addClass('theatre-suggest-item');
    if (s.isNew) el.createSpan({ cls: 'theatre-suggest-new', text: 'Nouveau personnage : ' });
    const name = el.createSpan({ cls: 'theatre-suggest-name', text: s.name });
    if (!s.isNew && this.host.settings.characterColors) {
      name.addClass('theatre-colored');
      name.style.setProperty('--theatre-hue', String(this.host.hues.hueOf(this.context?.file ?? null, s.name)));
    }
    if (s.description) el.createSpan({ cls: 'theatre-suggest-desc', text: s.description });
    if (s.predicted)   el.createSpan({ cls: 'theatre-suggest-hint', text: 'suivant probable' });
  }

  selectSuggestion(s: Suggestion): void {
    if (!this.context) return;
    const { editor, start, end } = this.context;
    // Remplace aussi la fin d'une étiquette existante (« **HAM|LET :** ») ou les ** ajoutés par l'appariement automatique.
    const rest = editor.getLine(end.line).slice(end.ch);
    const tail = rest.match(/^[^*:]*?\s*:\*\*[ \t]?/) ?? rest.match(/^\*\*[ \t]?/);
    const insertion = `${s.name} :** `;
    editor.replaceRange(insertion, start, { line: end.line, ch: end.ch + (tail?.[0].length ?? 0) });
    editor.setCursor({ line: start.line, ch: start.ch + insertion.length });
  }
}
