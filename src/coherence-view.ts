import { Notice, TFile } from 'obsidian';
import { playScope, resolvePlayFrom } from './assembler';
import { openCharacterSheet } from './character-sheets';
import type { Issue } from './coherence';
import { loadCoherence, type CoherenceData } from './coherence-query';
import { writeLink } from './relation-ops';
import { LiveQuery } from './ui/live-query';
import { openAt } from './ui/open-at';
import { PlayFileView } from './ui/play-file-view';
import CoherencePanel from './components/CoherencePanel.vue';

export const COHERENCE_VIEW_TYPE = 'theatre-coherence-view';

const MISSING: CoherenceData = { title: '', issues: [], message: 'Fichier introuvable.' };

/** « Cohérence de la pièce » : parenté, liens et rapports, présence en scène ; rafraîchie quand la pièce change. */
export class CoherenceView extends PlayFileView {
  private title = '';
  private query = new LiveQuery(() => this.loadIssues());

  getViewType()    { return COHERENCE_VIEW_TYPE; }
  getDisplayText() { return this.title ? `Cohérence — ${this.title}` : 'Cohérence de la pièce'; }
  getIcon()        { return 'list-checks'; }

  protected async openPlay(): Promise<void> {
    this.show(CoherencePanel, () => ({
      data:            this.query.data.value,
      onRefresh:       () => void this.query.refresh(),
      onOpen:          (path: string, line: number | null) => void this.goTo(path, line),
      onOpenCharacter: (name: string) => void this.withFile(f => openCharacterSheet(this.app, f, name)),
      onFix:           (issue: Issue) => void this.fix(issue),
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

  private file(): TFile | null {
    const file = this.app.vault.getAbstractFileByPath(this.filePath);
    return file instanceof TFile ? file : null;
  }

  private async withFile(action: (file: TFile) => Promise<void>): Promise<void> {
    const file = this.file();
    if (file) await action(file);
  }

  private async loadIssues(): Promise<CoherenceData> {
    const file = this.file();
    if (!file) return MISSING;
    this.playScope = playScope(resolvePlayFrom(this.app, file));
    const data = await loadCoherence(this.app, file);
    this.title = data.title;
    return data;
  }

  private async goTo(path: string, line: number | null): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) await openAt(this.app, file, line);
  }

  private async fix(issue: Issue): Promise<void> {
    if (!issue.fix) return;
    await this.withFile(f => writeLink(this.app, f, issue.fix!));
    new Notice(`Fiche de ${issue.fix.from} complétée.`);
    await this.query.refresh();
  }
}
