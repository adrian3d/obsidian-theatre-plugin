import type { App, TFile } from 'obsidian';
import { CARNET_SHEETS, createCarnetSheet } from '../carnet';
import { VueModal } from '../ui/vue-modal';
import NewCarnetSheet, { type NewCarnetSheetSpec } from '../components/NewCarnetSheet.vue';

export class NewCarnetSheetModal extends VueModal {
  constructor(app: App, private from: TFile) {
    super(app);
  }

  protected component() { return NewCarnetSheet; }

  protected props() {
    return {
      sheets:       CARNET_SHEETS,
      initialSheet: CARNET_SHEETS[0].id,
      onConfirm:    (spec: NewCarnetSheetSpec) => this.closeAfter(() => this.create(spec)),
      onCancel:     () => this.close(),
    };
  }

  private async create({ sheet, name }: NewCarnetSheetSpec): Promise<void> {
    const kind = CARNET_SHEETS.find(s => s.id === sheet) ?? CARNET_SHEETS[0];
    const file = await createCarnetSheet(this.app, this.from, kind, name);
    await this.app.workspace.getLeaf().openFile(file);
  }
}
