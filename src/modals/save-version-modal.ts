import type { App } from 'obsidian';
import { VueModal } from '../ui/vue-modal';
import SaveVersion from '../components/SaveVersion.vue';

export class SaveVersionModal extends VueModal {
  constructor(app: App, private initialLabel: string, private onSave: (label: string) => Promise<void>) {
    super(app);
  }

  protected component() { return SaveVersion; }

  protected props() {
    return {
      initialLabel: this.initialLabel,
      onConfirm:    (label: string) => this.closeAfter('Enregistrement de la version', () => this.onSave(label)),
      onCancel:     () => this.close(),
    };
  }
}
