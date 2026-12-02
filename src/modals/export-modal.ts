import type { App, TFolder } from 'obsidian';
import type { ExportContext } from '../export-context';
import type { ExportFormat } from '../exporters';
import type { LayoutOptions, SavedLayout } from '../layout';
import { roleChoices, type ExportOptions } from '../script';
import { showNativeSaveDialog } from '../ui/save-dialog';
import { VueModal } from '../ui/vue-modal';
import { vaultBasePath } from '../vault-path';
import { VaultFolderModal } from './vault-folder-modal';
import ExportDialog from '../components/ExportDialog.vue';

const nodePath = require('path') as typeof import('path');

export interface ExportSetup {
  ctx:          ExportContext;
  format:       ExportFormat;
  typography:   boolean;
  layout:       LayoutOptions;
  sceneCast:    boolean | null;
  characterList: boolean | null;
  order:        ExportOptions['characterListOrder'] | null;
  /** Dossier du dernier export de cette pièce, absolu ; null : celui de la pièce. */
  dir:          string | null;
  /** Rôle choisi d'avance (commande « texte d'un rôle »). */
  role?:        string | null;
  savedLayouts: SavedLayout[];
  saveLayouts:  (saved: SavedLayout[]) => void;
  confirm:      (absolutePath: string, options: ExportOptions, format: ExportFormat) => void;
}

interface BrowseResult { dir: string; filename?: string }

export class ExportModal extends VueModal {
  private absDir: string;

  constructor(app: App, private setup: ExportSetup) {
    super(app);
    const base = vaultBasePath(app);
    const out  = setup.ctx.outputDir;
    this.absDir = setup.dir || (base && out ? nodePath.join(base, out) : base || out || '');
  }

  onOpen(): void {
    this.modalEl.addClass('theatre-export-modal');
    super.onOpen();
  }

  protected component() { return ExportDialog; }

  protected props() {
    const { ctx, format, typography, layout, sceneCast, characterList, order, role, savedLayouts, saveLayouts } = this.setup;
    return {
      format,
      initialFilename:   ctx.defaultFilename,
      initialDir:        this.absDir,
      hasCast:           ctx.cast.length > 0,
      initialTypography: typography,
      initialLayout:     layout,
      initialSaved:      savedLayouts,
      initialSceneCast:  sceneCast,
      initialCharacterList: characterList,
      initialOrder:      order,
      roles:             roleChoices(ctx.raw, ctx.cast),
      initialRole:       role ?? null,
      onSaveLayouts:     saveLayouts,
      onBrowse:          (dir: string, name: string, chosen: ExportFormat) => this.browse(dir, name, chosen),
      onConfirm:         (absolutePath: string, options: ExportOptions, chosen: ExportFormat) => {
        this.setup.confirm(absolutePath, options, chosen);
        this.close();
      },
      onCancel:          () => this.close(),
    };
  }

  /** Dialogue natif « Enregistrer sous », sinon choix d'un dossier du coffre. */
  private async browse(dir: string, name: string, format: ExportFormat): Promise<BrowseResult | null> {
    const { ctx } = this.setup;
    const chosen = await showNativeSaveDialog(
      nodePath.join(dir || this.absDir, `${name || ctx.defaultFilename}.${format}`), format);
    if (chosen) return { dir: nodePath.dirname(chosen), filename: nodePath.basename(chosen, `.${format}`) };
    return new Promise(resolve => new VaultFolderModal(this.app, (folder: TFolder) => {
      const base = vaultBasePath(this.app);
      resolve({ dir: base ? nodePath.join(base, folder.path) : folder.path });
    }).open());
  }
}
