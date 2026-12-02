import type { App, TFolder } from 'obsidian';
import { createScene, sceneToFollow, suggestSceneName, type NewSceneSpec, type SceneAnchor } from '../new-scene';
import { VueModal } from '../ui/vue-modal';
import NewScene from '../components/NewScene.vue';

export class NewSceneModal extends VueModal {
  private after: SceneAnchor | null;

  constructor(app: App, private folder: TFolder, private characters: string[]) {
    super(app);
    this.after = sceneToFollow(app, folder);
  }

  protected component() { return NewScene; }

  protected props() {
    return {
      folderLabel:        this.folder.path || '(racine du coffre)',
      suggestedName:      suggestSceneName(this.folder),
      afterLabel:         this.after?.file.basename ?? null,
      suggestedNameAfter: this.after ? `Scène ${this.after.number}` : null,
      characters:         this.characters,
      onConfirm:          (spec: NewSceneSpec) => this.closeAfter('Création de la scène', () => this.create(spec)),
      onCancel:           () => this.close(),
    };
  }

  private async create(spec: NewSceneSpec): Promise<void> {
    const file = await createScene(this.app, this.folder, spec, this.after);
    await this.app.workspace.getLeaf().openFile(file);
  }
}
