import type { App } from 'obsidian';
import { VueModal } from '../ui/vue-modal';
import RenameCharacter, { type CharacterRename } from '../components/RenameCharacter.vue';

export class RenameCharacterModal extends VueModal {
  constructor(
    app: App,
    private characters: { name: string; count: number }[],
    private from: string,
    private suggestion: string,
    private onRename: (rename: CharacterRename) => Promise<void>,
  ) {
    super(app);
  }

  protected component() { return RenameCharacter; }

  protected props() {
    return {
      characters:  this.characters,
      initialFrom: this.from,
      initialTo:   this.suggestion,
      onConfirm:   (rename: CharacterRename) => this.closeAfter('Renommage', () => this.onRename(rename)),
      onCancel:    () => this.close(),
    };
  }
}
