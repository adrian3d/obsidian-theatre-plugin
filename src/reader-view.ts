import { Component, MarkdownRenderer, TFile } from 'obsidian';
import { shallowRef } from 'vue';
import { playEntryFile, playScope, playTitle, sceneBlock, resolvePlayFrom } from './assembler';
import { stripNotes } from './notes';
import { PlayFileView } from './ui/play-file-view';
import PlayReader from './components/PlayReader.vue';
import { openAt } from './ui/open-at';

export const READER_VIEW_TYPE = 'theatre-reader-view';

export class PlayReaderView extends PlayFileView {
  private title        = '';
  private revision     = shallowRef(0);
  private withoutNotes = shallowRef(false);
  private rendered: Component | null = null;

  getViewType()    { return READER_VIEW_TYPE; }
  getDisplayText() { return this.title ? `Relecture — ${this.title}` : 'Relecture'; }
  getIcon()        { return 'book-open'; }

  protected async openPlay(): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(this.filePath);
    if (!(file instanceof TFile)) return;

    const play = resolvePlayFrom(this.app, file);
    this.title = play.root ? await playTitle(this.app, play.root) : playEntryFile(this.app, file).basename;
    this.playScope = playScope(play);
    this.show(PlayReader, () => ({
      title:    this.title,
      revision: this.revision.value,
      withoutNotes: this.withoutNotes.value,
      onTogglePreview: () => { this.withoutNotes.value = !this.withoutNotes.value; },
      render:   (el: HTMLElement) => this.renderPlay(el),
    }));
  }

  protected async playChanged(): Promise<void> {
    this.revision.value++;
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
    const play = resolvePlayFrom(this.app, file);
    let currentAct: string | null = null;

    for (const scene of play.files) {
      const act = play.root && scene.parent && scene.parent !== play.root ? scene.parent.name : null;
      if (act && act !== currentAct) el.createEl('h2', { cls: 'theatre-reader-act', text: act });
      currentAct = act;

      const box  = el.createDiv({ cls: 'theatre-reader-scene' });
      const edit = box.createEl('button', { cls: 'theatre-reader-edit', text: 'Modifier' });
      edit.setAttr('aria-label', scene.path);
      edit.addEventListener('click', () => void openAt(this.app, scene));
      const source   = await sceneBlock(this.app, scene);
      const markdown = this.withoutNotes.value ? stripNotes(source) : source;
      await MarkdownRenderer.render(this.app, markdown, box.createDiv(), scene.path, component);
    }
  }
}
