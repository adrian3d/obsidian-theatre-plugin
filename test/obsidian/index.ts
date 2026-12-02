// Double d'Obsidian pour les tests : le paquet `obsidian` ne contient que des types.
import { StateField } from '@codemirror/state';

export { FakeApp as App } from './fake-app';
export type { FakeApp } from './fake-app';
export { TAbstractFile, TFile, TFolder } from './files';

export const Platform = { isMacOS: false, isDesktop: true, isMobile: false };

export function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/|\/$/g, '') || '/';
}

export interface Debouncer<T extends unknown[]> {
  (...args: T): Debouncer<T>;
  cancel(): Debouncer<T>;
  run(): void;
}

export function debounce<T extends unknown[]>(fn: (...args: T) => unknown, wait = 0, resetTimer = false): Debouncer<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: T | null = null;
  const debounced = ((...args: T) => {
    lastArgs = args;
    if (timer && !resetTimer) return debounced;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; fn(...(lastArgs as T)); }, wait);
    return debounced;
  }) as Debouncer<T>;
  debounced.cancel = () => { if (timer) clearTimeout(timer); timer = null; return debounced; };
  debounced.run = () => { if (!timer) return; debounced.cancel(); fn(...(lastArgs as T)); };
  return debounced;
}

export const notices: { message: string; duration?: number }[] = [];

export class Notice {
  noticeEl: HTMLElement;
  constructor(message: string | DocumentFragment, public duration?: number) {
    this.noticeEl = document.createElement('div');
    if (typeof message === 'string') this.noticeEl.textContent = message;
    else this.noticeEl.append(message);
    notices.push({ message: this.noticeEl.textContent ?? '', duration });
  }
  setMessage(message: string): this { this.noticeEl.textContent = message; return this; }
  hide(): void { this.noticeEl.remove(); }
}

export class Component {
  private children: Component[] = [];
  private cleanups: (() => void)[] = [];
  load(): void { this.onload(); }
  onload(): void { /* surchargé */ }
  unload(): void { this.cleanups.forEach(f => f()); this.children.forEach(c => c.unload()); this.onunload(); }
  onunload(): void { /* surchargé */ }
  addChild<T extends Component>(c: T): T { this.children.push(c); c.load(); return c; }
  register(cb: () => void): void { this.cleanups.push(cb); }
  registerEvent(_ref: unknown): void { /* rien */ }
  registerDomEvent(el: EventTarget, type: string, cb: EventListener): void {
    el.addEventListener(type, cb);
    this.register(() => el.removeEventListener(type, cb));
  }
  registerInterval(id: number): number { return id; }
}

export class Modal {
  modalEl = document.createElement('div');
  contentEl = document.createElement('div');
  titleEl = document.createElement('div');
  scope = { register: () => undefined };
  constructor(public app: unknown) { this.modalEl.append(this.titleEl, this.contentEl); }
  open(): void { document.body.append(this.modalEl); this.onOpen(); }
  close(): void { this.onClose(); this.modalEl.remove(); }
  onOpen(): void { /* surchargé */ }
  onClose(): void { /* surchargé */ }
  setTitle(title: string): this { this.titleEl.textContent = title; return this; }
}

export abstract class FuzzySuggestModal<T> extends Modal {
  placeholder = '';
  setPlaceholder(p: string): void { this.placeholder = p; }
  setInstructions(_i: unknown): void { /* rien */ }
  abstract getItems(): T[];
  abstract getItemText(item: T): string;
  abstract onChooseItem(item: T, evt: MouseEvent | KeyboardEvent): void;
}

export abstract class EditorSuggest<T> {
  context: unknown = null;
  limit = 100;
  constructor(public app: unknown) {}
  close(): void { /* rien */ }
  abstract onTrigger(cursor: unknown, editor: unknown, file: unknown): unknown;
  abstract getSuggestions(context: unknown): T[] | Promise<T[]>;
  abstract renderSuggestion(value: T, el: HTMLElement): void;
  abstract selectSuggestion(value: T, evt: MouseEvent | KeyboardEvent): void;
}

export class ItemView extends Component {
  containerEl = document.createElement('div');
  contentEl: HTMLElement;
  app: unknown;
  constructor(public leaf: { app?: unknown; view?: unknown }) {
    super();
    this.app = leaf.app;
    this.containerEl.append(document.createElement('div'));
    this.contentEl = document.createElement('div');
    this.containerEl.append(this.contentEl);
  }
  getViewType(): string { return ''; }
  getDisplayText(): string { return ''; }
  getState(): Record<string, unknown> { return {}; }
  async setState(_state: unknown, _result: unknown): Promise<void> { /* rien */ }
  async onOpen(): Promise<void> { /* surchargé */ }
  async onClose(): Promise<void> { /* surchargé */ }
  addAction(_icon: string, _title: string, _cb: () => void): HTMLElement { return document.createElement('div'); }
}

export class MarkdownView {
  file: unknown = null;
  editor: unknown = null;
  mode: 'source' | 'preview' = 'source';
  saves = 0;
  currentMode = {
    scroll: 0,
    applyScroll(line: number): void { this.scroll = line; },
    getScroll(): number { return this.scroll; },
  };
  getMode(): string { return this.mode; }
  getViewData(): string { return (this.editor as { getValue?: () => string } | null)?.getValue?.() ?? ''; }
  async save(): Promise<void> { this.saves++; }
}

export const MarkdownRenderer = {
  async render(_app: unknown, markdown: string, el: HTMLElement): Promise<void> {
    const p = document.createElement('div');
    p.className = 'rendered-markdown';
    p.textContent = markdown;
    el.append(p);
  },
};

export class MenuItem {
  title = '';
  handler: (() => unknown) | null = null;
  setTitle(t: string): this { this.title = t; return this; }
  setIcon(_i: string): this { return this; }
  setSection(_s: string): this { return this; }
  onClick(cb: () => unknown): this { this.handler = cb; return this; }
}

export class Menu {
  items: MenuItem[] = [];
  addItem(cb: (item: MenuItem) => void): this {
    const item = new MenuItem();
    cb(item);
    this.items.push(item);
    return this;
  }
  addSeparator(): this { return this; }
}

export class MarkdownRenderChild extends Component {
  constructor(public containerEl: HTMLElement) { super(); }
}

export class Plugin extends Component {
  manifest = { id: 'theatre-writer', version: '0.0.0' };
  private data: unknown = null;
  constructor(public app: unknown, manifest?: { id: string; version: string }) { super(); if (manifest) this.manifest = manifest; }
  async loadData(): Promise<unknown> { return this.data; }
  async saveData(d: unknown): Promise<void> { this.data = JSON.parse(JSON.stringify(d)); }
  addCommand(c: unknown): unknown { return c; }
  addRibbonIcon(): HTMLElement { return document.createElement('div'); }
  addStatusBarItem(): HTMLElement { return document.createElement('div'); }
  addSettingTab(_t: unknown): void { /* rien */ }
  registerView(_t: string, _f: unknown): void { /* rien */ }
  registerEditorExtension(_e: unknown): void { /* rien */ }
  registerEditorSuggest(_s: unknown): void { /* rien */ }
  registerMarkdownPostProcessor(_p: unknown): void { /* rien */ }
  registerMarkdownCodeBlockProcessor(_lang: string, _p: unknown): void { /* rien */ }
}

export class PluginSettingTab {
  containerEl = document.createElement('div');
  constructor(public app: unknown, public plugin: unknown) {}
  display(): void { /* surchargé */ }
}

export class Setting {
  settingEl = document.createElement('div');
  constructor(containerEl: HTMLElement) { containerEl.append(this.settingEl); }
  setName(n: string): this { this.settingEl.dataset.name = n; return this; }
  setDesc(_d: string | DocumentFragment): this { return this; }
  setHeading(): this { return this; }
  addToggle(_cb: unknown): this { return this; }
  addText(_cb: unknown): this { return this; }
  addTextArea(_cb: unknown): this { return this; }
  addDropdown(_cb: unknown): this { return this; }
  addButton(_cb: unknown): this { return this; }
  addSlider(_cb: unknown): this { return this; }
}

export const editorInfoField = StateField.define<{ file: unknown } | null>({
  create: () => null,
  update: v => v,
});

export type WorkspaceLeaf = { view: unknown; app?: unknown };
export type Editor = unknown;
export type EditorPosition = { line: number; ch: number };
export type EditorSuggestContext = unknown;
export type EditorSuggestTriggerInfo = unknown;
export type ViewStateResult = unknown;
