import type { App } from 'obsidian';
import { VueModal } from '../ui/vue-modal';
import CreateSheets from '../components/CreateSheets.vue';
import type { SheetPlan } from '../character-sheets';

export class CreateSheetsModal extends VueModal {
  constructor(app: App, private plan: SheetPlan, private onCreate: (names: string[]) => Promise<void>) {
    super(app);
  }

  protected component() { return CreateSheets; }

  protected props() {
    return {
      missing:   this.plan.missing,
      outdated:  this.plan.outdated.length,
      onConfirm: (names: string[]) => this.closeAfter('Création des fiches', () => this.onCreate(names)),
      onCancel:  () => this.close(),
    };
  }
}
