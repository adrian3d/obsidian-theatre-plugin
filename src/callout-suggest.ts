import {
  App, Editor, EditorPosition,
  EditorSuggest, EditorSuggestContext, EditorSuggestTriggerInfo,
  TFile,
} from 'obsidian';
import type { TheatreHost } from './host';
import { calloutInputAt, NOTE_CALLOUTS } from './note-input';
import { rankCharacters, rankNatures, rapportInputAt, type RapportInput } from './rapport-input';
import { loadRelations } from './relations-query';
import { characterStats, sceneAt } from './stats';
import { isTheatreContent } from './editor/context';

type CastHost = Pick<TheatreHost, 'characters'>;

export type CalloutSuggestion =
  | { kind: 'callout' }
  | { kind: 'note-callout'; callout: string; label: string }
  | { kind: 'name'; name: string; inScene: boolean; then: 'arrow' | 'nature' }
  | { kind: 'arrow'; arrow: string; label: string }
  | { kind: 'nature'; nature: string; uses: number };

const ARROWS = [
  { arrow: '→', label: 'son rapport envers l’autre' },
  { arrow: '↔', label: 'rapport mutuel' },
  { arrow: '←', label: 'le rapport de l’autre envers lui' },
];

/** Les rapports se relisent dans toute la pièce : pas à chaque frappe. */
const NATURES_TTL = 5000;

/**
 * Saisie des repères `> [!rapport] …` et des encadrés de notes `> [!note] …`.
 * Un seul EditorSuggest gère le déclencheur commun `> [` pour éviter deux suggestions concurrentes.
 */
export class CalloutSuggest extends EditorSuggest<CalloutSuggestion> {
  private input: RapportInput | null = null;
  /** Personnages de la pièce, lus en proposant le premier nom : de quoi savoir s’il est complet. */
  private names: { file: string; list: string[] } = { file: '', list: [] };
  private natures: { play: string; at: number; used: Map<string, number> } | null = null;

  constructor(app: App, private host: CastHost) {
    super(app);
    this.limit = 12;
  }

  onTrigger(cursor: EditorPosition, editor: Editor, file: TFile | null): EditorSuggestTriggerInfo | null {
    const line = editor.getLine(cursor.line);
    const before = line.slice(0, cursor.ch);
    if (!file || !/^\s*>/.test(before)) return null;
    // Avant toute lecture de la pièce (repère collé), le nom de la ligne fait foi.
    const names = this.names.file === file.path ? this.names.list : this.lineNames(before);
    const input = calloutInputAt(before, line.slice(cursor.ch)) ?? rapportInputAt(before, names);
    const bare = input?.stage === 'callout' && 'bare' in input && input.bare === true;
    if (!input || (bare && !isTheatreContent(this.app, editor.getValue(), file))) {
      this.input = null;
      return null;
    }
    this.input = input;
    return { start: { line: cursor.line, ch: input.start }, end: cursor, query: input.query };
  }

  async getSuggestions(ctx: EditorSuggestContext): Promise<CalloutSuggestion[]> {
    const input = this.input;
    if (!input || !ctx.file) return [];
    if (input.stage === 'callout') {
      const suggestions: CalloutSuggestion[] = [];
      if ('rapport'.startsWith(input.query)) suggestions.push({ kind: 'callout' });
      for (const note of NOTE_CALLOUTS) {
        if (note.kind.startsWith(input.query)) suggestions.push({ kind: 'note-callout', callout: note.kind, label: note.label });
      }
      return suggestions;
    }
    if (input.stage === 'arrow') return ARROWS.filter(a => !input.query || a.arrow === input.query || '-<>'.includes(input.query[0])).map(a => ({ kind: 'arrow', ...a }));

    const content = ctx.editor.getValue();
    if (input.stage === 'nature') {
      return rankNatures(await this.usedNatures(ctx.file), input.query).map(n => ({ kind: 'nature', ...n }));
    }
    const cast  = await this.host.characters.playCast(ctx.file, content);
    this.names  = { file: ctx.file.path, list: cast.names };
    const lines = content.split('\n');
    const span  = sceneAt(lines, ctx.start.line);
    const scene = [...characterStats(lines.slice(span.from, span.to).join('\n')).keys()];
    const except = input.stage === 'to' ? input.from : undefined;
    return rankCharacters(cast.names, scene, input.query, except)
      .map(c => ({ kind: 'name', ...c, then: input.stage === 'from' ? 'arrow' : 'nature' }));
  }

  renderSuggestion(s: CalloutSuggestion, el: HTMLElement): void {
    el.addClass('theatre-suggest-item');
    switch (s.kind) {
      case 'callout':
        el.createSpan({ text: '[!rapport]' });
        el.createSpan({ cls: 'theatre-suggest-hint', text: 'rapport entre deux personnages' });
        break;
      case 'note-callout':
        el.createSpan({ text: `[!${s.callout}]` });
        el.createSpan({ cls: 'theatre-suggest-hint', text: s.label });
        break;
      case 'name':
        el.createSpan({ cls: 'theatre-suggest-name', text: s.name });
        if (s.inScene) el.createSpan({ cls: 'theatre-suggest-hint', text: 'dans la scène' });
        break;
      case 'arrow':
        el.createSpan({ cls: 'theatre-suggest-arrow', text: s.arrow });
        el.createSpan({ cls: 'theatre-suggest-hint', text: s.label });
        break;
      case 'nature':
        el.createSpan({ text: s.nature });
        if (s.uses > 0) el.createSpan({ cls: 'theatre-suggest-hint', text: `× ${s.uses}` });
        break;
    }
  }

  selectSuggestion(s: CalloutSuggestion): void {
    if (!this.context) return;
    const { editor, start, end } = this.context;
    const rest = editor.getLine(end.line).slice(end.ch);
    const bare = this.input?.stage === 'callout' && 'bare' in this.input && this.input.bare === true;
    const calloutTail = bare ? rest.match(/^\s*/) : rest.match(/^\]?\s?/);
    let insertion = '';
    let swallow = 0;
    switch (s.kind) {
      case 'callout':
        insertion = `${bare ? ' ' : ''}[!rapport] `;
        swallow = calloutTail?.[0].length ?? 0;
        break;
      case 'note-callout':
        insertion = `${bare ? ' ' : ''}[!${s.callout}] `;
        swallow = calloutTail?.[0].length ?? 0;
        break;
      case 'name':
        insertion = s.then === 'arrow' ? `${s.name} ` : `${s.name} : `;
        break;
      case 'arrow':
        insertion = `${s.arrow} `;
        break;
      case 'nature':
        insertion = s.nature;
        break;
    }
    editor.replaceRange(insertion, start, { line: end.line, ch: end.ch + swallow });
    editor.setCursor({ line: start.line, ch: start.ch + insertion.length });
  }

  /** Les noms écrits dans la ligne, pour reconnaître la fin du premier : celui qui précède la flèche en cours. */
  private lineNames(before: string): string[] {
    const head = before.match(/^\s*>\s*\[!rapport\][+-]?\s+(.+?)\s+\S{0,3}$/i);
    return head ? [head[1]] : [];
  }

  private async usedNatures(file: TFile): Promise<Map<string, number>> {
    const now = Date.now();
    if (this.natures && this.natures.play === file.path && now - this.natures.at < NATURES_TTL) return this.natures.used;
    const used = new Map<string, number>();
    for (const s of (await loadRelations(this.app, file)).steps) used.set(s.nature, (used.get(s.nature) ?? 0) + 1);
    this.natures = { play: file.path, at: now, used };
    return used;
  }
}
