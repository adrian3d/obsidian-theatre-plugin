import type { App, TFile } from 'obsidian';
import { CARNET_SHEETS, CHARACTER_SHEET, SHEET_CHOICES, createCarnetSheet } from '../carnet';
import { openCharacterSheet } from '../character-sheets';
import { VueModal } from '../ui/vue-modal';
import NewCarnetSheet, { type NewCarnetSheetSpec } from '../components/NewCarnetSheet.vue';
import { nameKey } from '../cast';

export class NewCarnetSheetModal extends VueModal {
  constructor(app: App, private from: TFile) {
    super(app);
  }

  protected component() { return NewCarnetSheet; }

  protected props() {
    return {
      sheets:       SHEET_CHOICES,
      initialSheet: SHEET_CHOICES[0].id,
      onConfirm:    (spec: NewCarnetSheetSpec) => this.closeAfter('Création de la fiche', () => this.create(spec)),
      onCancel:     () => this.close(),
    };
  }

  private async create({ sheet, name }: NewCarnetSheetSpec): Promise<void> {
    if (sheet === CHARACTER_SHEET) return openCharacterSheet(this.app, this.from, nameKey(name));
    const kind = CARNET_SHEETS.find(s => s.id === sheet) ?? CARNET_SHEETS[0];
    const file = await createCarnetSheet(this.app, this.from, kind, name);
    await this.app.workspace.getLeaf().openFile(file);
  }
}
