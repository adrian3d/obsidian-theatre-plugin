import type { App, TFolder } from 'obsidian';
import { createPlay, type NewPlaySpec } from '../new-play';
import { VueModal } from '../ui/vue-modal';
import NewPlay from '../components/NewPlay.vue';

export class NewPlayModal extends VueModal {
  /** `targetFolder` : dossier choisi au menu contextuel ; sinon celui du fichier actif, sinon la racine. */
  constructor(app: App, private author: string, private targetFolder: TFolder | null = null) {
    super(app);
  }

  protected component() { return NewPlay; }

  protected props() {
    return {
      initialAuthor: this.author,
      onConfirm:     (spec: NewPlaySpec) => this.closeAfter('Création de la pièce', () => this.create(spec)),
      onCancel:      () => this.close(),
    };
  }

  private async create(spec: NewPlaySpec): Promise<void> {
    const folder = this.targetFolder?.path ?? this.app.workspace.getActiveFile()?.parent?.path ?? '';
    const file   = await createPlay(this.app, folder, spec);
    await this.app.workspace.getLeaf().openFile(file);
  }
}
