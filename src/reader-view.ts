import { Component, ItemView, MarkdownRenderer, TAbstractFile, TFile, WorkspaceLeaf, debounce, type ViewStateResult } from 'obsidian';
import { createApp, type App as VueApp } from 'vue';
import { playTitle, resolvePlay, sceneBlock } from './assembler';
import PlayReader from './components/PlayReader.vue';

export const READER_VIEW_TYPE = 'theatre-reader-view';

interface ReaderState { file?: string }

export class PlayReaderView extends ItemView {
  private filePath = '';
  private title    = '';
  private playScope = '';
  private vueApp: VueApp | null = null;
  private vm: { refresh: () => Promise<void> } | null = null;
  private rendered: Component | null = null;
  private scheduleRefresh = debounce(() => void this.vm?.refresh(), 1000, true);

  constructor(leaf: WorkspaceLeaf) {
    super(leaf);
  }

  getViewType()    { return READER_VIEW_TYPE; }
  getDisplayText() { return this.title ? `Relecture — ${this.title}` : 'Relecture'; }
  getIcon()        { return 'book-open'; }

  getState(): Record<string, unknown> {
    return { file: this.filePath };
  }

  async setState(state: ReaderState, result: ViewStateResult): Promise<void> {
    this.filePath = state?.file ?? '';
    await super.setState(state, result);
    await this.mount();
  }

  async onOpen(): Promise<void> {
    this.registerEvent(this.app.vault.on('modify', f => { if (this.concerns(f)) this.scheduleRefresh(); }));
  }

  async onClose(): Promise<void> {
    this.scheduleRefresh.cancel();
    this.vueApp?.unmount();
    this.vueApp = null;
    this.vm = null;
    this.contentEl.empty();
  }

  private concerns(f: TAbstractFile): boolean {
    return f.path === this.filePath || (this.playScope !== '' && f.path.startsWith(this.playScope));
  }

  private async mount(): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(this.filePath);
    if (!(file instanceof TFile)) return;

    const play = resolvePlay(this.app, file);
    this.title = play.root ? await playTitle(this.app, play.root) : file.basename;
    this.playScope = play.root && !play.root.isRoot() ? `${play.root.path}/` : '';

    this.vueApp?.unmount();
    this.contentEl.empty();
    this.vueApp = createApp(PlayReader, { title: this.title, render: (el: HTMLElement) => this.renderPlay(el) });
    this.vm = this.vueApp.mount(this.contentEl) as unknown as { refresh: () => Promise<void> };
  }

  private async renderPlay(el: HTMLElement): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(this.filePath);
    el.empty();
    if (!(file instanceof TFile)) {
      el.createEl('p', { cls: 'theatre-no-data', text: 'Fichier introuvable.' });
      return;
    }

    this.rendered?.unload();
    const component = this.rendered = this.addChild(new Component());
    const play = resolvePlay(this.app, file);
    let currentAct: string | null = null;

    for (const scene of play.files) {
      const act = play.root && scene.parent && scene.parent !== play.root ? scene.parent.name : null;
      if (act && act !== currentAct) el.createEl('h2', { cls: 'theatre-reader-act', text: act });
      currentAct = act;

      const box  = el.createDiv({ cls: 'theatre-reader-scene' });
      const edit = box.createEl('button', { cls: 'theatre-reader-edit', text: 'Modifier' });
      edit.setAttr('aria-label', scene.path);
      edit.addEventListener('click', () => void this.app.workspace.getLeaf('tab').openFile(scene));
      await MarkdownRenderer.render(this.app, await sceneBlock(this.app, scene), box.createDiv(), scene.path, component);
    }
  }
}
