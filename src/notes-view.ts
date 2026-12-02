import { MarkdownView, TFile } from 'obsidian';
import { loadPlayNotes, type NotesData } from './notes-query';
import { LiveQuery } from './ui/live-query';
import { PlayFileView } from './ui/play-file-view';
import { playScope, resolvePlay } from './assembler';
import NotesPanel from './components/NotesPanel.vue';

export const NOTES_VIEW_TYPE = 'theatre-notes-view';

const MISSING: NotesData = { title: '', total: 0, groups: [], message: 'Fichier introuvable.' };

export class NotesView extends PlayFileView {
  private title = '';
  private query = new LiveQuery(() => this.loadNotes());

  getViewType()    { return NOTES_VIEW_TYPE; }
  getDisplayText() { return this.title ? `Notes — ${this.title}` : 'Notes de la pièce'; }
  getIcon()        { return 'sticky-note'; }

  protected async openPlay(): Promise<void> {
    this.show(NotesPanel, () => ({
      data:       this.query.data.value,
      onRefresh:  () => void this.query.refresh(),
      onOpenNote: (path: string, line: number) => void this.openNote(path, line),
    }));
    await this.query.refresh();
  }

  protected playChanged(): Promise<void> {
    return this.query.refresh();
  }

  async onClose(): Promise<void> {
    this.query.stop();
    await super.onClose();
  }

  private async loadNotes(): Promise<NotesData> {
    const file = this.app.vault.getAbstractFileByPath(this.filePath);
    if (!(file instanceof TFile)) return MISSING;
    this.playScope = playScope(resolvePlay(this.app, file));
    const data = await loadPlayNotes(this.app, file);
    this.title = data.title;
    return data;
  }

  private async openNote(path: string, line: number): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) return;
    const opened = this.app.workspace.getLeavesOfType('markdown')
      .find(l => l.view instanceof MarkdownView && l.view.file?.path === path);
    const leaf = opened ?? this.app.workspace.getLeaf('tab');
    await leaf.openFile(file, { active: true, eState: { line } });
  }
}
