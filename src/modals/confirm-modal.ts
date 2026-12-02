import type { App } from 'obsidian';
import { VueModal } from '../ui/vue-modal';
import ConfirmAction from '../components/ConfirmAction.vue';

export interface ConfirmSpec {
  title:        string;
  paragraphs:   string[];
  items?:       string[];
  after?:       string[];
  confirmLabel: string;
  /** Nom de l'action, pour signaler son échec. */
  action:       string;
  onConfirm:    () => Promise<void>;
}

/** Demande l'accord avant une action qui touche autre chose que la pièce (les réglages d'un autre plugin…). */
export class ConfirmModal extends VueModal {
  constructor(app: App, private spec: ConfirmSpec) {
    super(app);
  }

  protected component() { return ConfirmAction; }

  protected props() {
    const { onConfirm, action, ...shown } = this.spec;
    return {
      ...shown,
      onConfirm: () => this.closeAfter(action, onConfirm),
      onCancel:  () => this.close(),
    };
  }
}
