import { FuzzySuggestModal, type App, type TFolder } from 'obsidian';

export class VaultFolderModal extends FuzzySuggestModal<TFolder> {
  constructor(app: App, private onSelect: (folder: TFolder) => void) {
    super(app);
    this.setPlaceholder('Choisir un dossier dans le coffre…');
  }

  getItems(): TFolder[] {
    return [this.app.vault.getRoot(), ...this.app.vault.getAllFolders()].sort((a, b) => a.path.localeCompare(b.path));
  }

  getItemText(folder: TFolder): string {
    return folder.path === '/' ? '/ (racine du coffre)' : folder.path;
  }

  onChooseItem(folder: TFolder): void {
    this.onSelect(folder);
  }
}
