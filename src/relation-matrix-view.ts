import { TFile } from 'obsidian';
import { openCharacterSheet } from './character-sheets';
import { writeRelationCanvas } from './relation-canvas-file';
import { loadRelationMatrix, type MatrixData } from './relations-query';
import { LiveQuery } from './ui/live-query';
import { openAt } from './ui/open-at';
import { PlayFileView } from './ui/play-file-view';
import { playScope, resolvePlayFrom } from './assembler';
import RelationMatrix from './components/RelationMatrix.vue';

export const RELATION_MATRIX_VIEW_TYPE = 'theatre-relation-matrix-view';

export class RelationMatrixView extends PlayFileView {
  private title = '';
  private query = new LiveQuery<MatrixData | null>(() => this.loadMatrix());

  constructor(leaf: ConstructorParameters<typeof PlayFileView>[0], private canvasEnabled: () => boolean) {
    super(leaf);
  }

  getViewType()    { return RELATION_MATRIX_VIEW_TYPE; }
  getDisplayText() { return this.title ? `Relations — ${this.title}` : 'Matrice des relations'; }
  getIcon()        { return 'network'; }

  protected async openPlay(): Promise<void> {
    this.show(RelationMatrix, () => ({
      data:            this.query.data.value,
      canvas:          this.canvasEnabled(),
      onRefresh:       () => void this.query.refresh(),
      onOpenStep:      (path: string, line: number | null) => void this.openPath(path, line),
      onOpenCharacter: (name: string) => void this.withFile(f => openCharacterSheet(this.app, f, name)),
      onCanvas:        (upTo: number) => void this.withFile(f => writeRelationCanvas(this.app, f, upTo)),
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

  private async loadMatrix(): Promise<MatrixData | null> {
    const file = this.file();
    if (!file) return null;
    this.playScope = playScope(resolvePlayFrom(this.app, file));
    const data = await loadRelationMatrix(this.app, file);
    this.title = data.title;
    return data;
  }

  private async openPath(path: string, line: number | null): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) await openAt(this.app, file, line);
  }
}
