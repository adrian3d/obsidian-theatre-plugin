import { Platform } from 'obsidian';
import { VueModal } from '../ui/vue-modal';
import Shortcuts from '../components/Shortcuts.vue';

export class ShortcutsModal extends VueModal {
  protected component() { return Shortcuts; }

  protected props() {
    return { mod: Platform.isMacOS ? '⌘' : 'Ctrl', onClose: () => this.close() };
  }
}
