import type { App, Editor } from 'obsidian';
import type { CharacterChoice } from '../characters';
import { insertReplyLabel } from '../editor-commands';
import { VueModal } from '../ui/vue-modal';
import InsertCharacter from '../components/InsertCharacter.vue';

export class InsertCharacterModal extends VueModal {
  constructor(app: App, private editor: Editor, private characters: CharacterChoice[]) {
    super(app);
  }

  protected component() { return InsertCharacter; }

  protected props() {
    return {
      characters: this.characters,
      onSelect:   (name: string) => { insertReplyLabel(this.editor, name); this.close(); },
    };
  }
}
