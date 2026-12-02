import type { FakeApp } from './fake-app';
import type { TFile } from './files';
import { MarkdownView } from './index';

export interface Pos { line: number; ch: number }

/** Éditeur Obsidian réduit à un texte, un curseur et une sélection. */
export class FakeEditor {
  private cursor: Pos = { line: 0, ch: 0 };
  private anchor: Pos | null = null;

  constructor(private text = '') {}

  /** `|` marque le curseur ; `[` et `]` la sélection. */
  static at(marked: string): FakeEditor {
    const editor = new FakeEditor();
    const open = marked.indexOf('[');
    if (open >= 0) {
      const close = marked.indexOf(']');
      editor.text = marked.slice(0, open) + marked.slice(open + 1, close) + marked.slice(close + 1);
      editor.anchor = editor.offsetToPos(open);
      editor.cursor = editor.offsetToPos(close - 1);
      return editor;
    }
    const bar = marked.indexOf('|');
    editor.text = bar >= 0 ? marked.slice(0, bar) + marked.slice(bar + 1) : marked;
    editor.cursor = editor.offsetToPos(Math.max(bar, 0));
    return editor;
  }

  /** Le texte avec `|` à la place du curseur. */
  marked(): string {
    const at = this.posToOffset(this.cursor);
    return this.text.slice(0, at) + '|' + this.text.slice(at);
  }

  getValue(): string { return this.text; }
  setValue(text: string): void { this.text = text; this.cursor = { line: 0, ch: 0 }; this.anchor = null; }
  getLine(line: number): string { return this.text.split('\n')[line] ?? ''; }
  lineCount(): number { return this.text.split('\n').length; }
  getCursor(): Pos { return { ...this.cursor }; }
  setLine(line: number, text: string): void {
    const lines = this.text.split('\n');
    lines[line] = text;
    this.text = lines.join('\n');
  }
  setCursor(pos: Pos): void { this.cursor = { ...pos }; this.anchor = null; }

  scrollIntoView(_range: { from: Pos; to: Pos }, _center?: boolean): void { /* rien */ }
  focus(): void { /* rien */ }

  getSelection(): string {
    if (!this.anchor) return '';
    const [a, b] = this.selectionOffsets();
    return this.text.slice(a, b);
  }

  replaceSelection(replacement: string): void {
    const [a, b] = this.anchor ? this.selectionOffsets() : [this.posToOffset(this.cursor), this.posToOffset(this.cursor)];
    this.text = this.text.slice(0, a) + replacement + this.text.slice(b);
    this.anchor = null;
    this.cursor = this.offsetToPos(a + replacement.length);
  }

  replaceRange(replacement: string, from: Pos, to: Pos = from): void {
    const a = this.posToOffset(from);
    const b = this.posToOffset(to);
    const cursor = this.posToOffset(this.cursor);
    this.text = this.text.slice(0, a) + replacement + this.text.slice(b);
    this.anchor = null;
    if (cursor > b) this.cursor = this.offsetToPos(cursor + replacement.length - (b - a));
    else if (cursor > a) this.cursor = this.offsetToPos(a);
  }

  posToOffset(pos: Pos): number {
    const lines = this.text.split('\n');
    let offset = 0;
    for (let i = 0; i < pos.line && i < lines.length; i++) offset += lines[i].length + 1;
    return offset + pos.ch;
  }

  offsetToPos(offset: number): Pos {
    const before = this.text.slice(0, offset).split('\n');
    return { line: before.length - 1, ch: before[before.length - 1].length };
  }

  private selectionOffsets(): [number, number] {
    const a = this.posToOffset(this.anchor!);
    const b = this.posToOffset(this.cursor);
    return a <= b ? [a, b] : [b, a];
  }
}

/** Onglet Markdown ouvert sur `file`, dont l'éditeur contient `text`. */
export function openMarkdownView(
  app: FakeApp,
  file: TFile,
  text: string,
  options: { mode?: 'source' | 'preview'; active?: boolean } = {},
): MarkdownView & { editor: FakeEditor } {
  const view = new MarkdownView() as MarkdownView & { editor: FakeEditor };
  view.file = file;
  view.editor = new FakeEditor(text);
  view.mode = options.mode ?? 'source';
  app.workspace.leaves.push({ view });
  if (options.active) app.workspace.activeView = view;
  return view;
}
