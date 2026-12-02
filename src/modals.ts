import { App, Editor, FuzzySuggestModal, Modal, Notice, Platform, TFile, TFolder } from 'obsidian';
import { createApp, type App as VueApp } from 'vue';
import type TheatreWriterPlugin from './main';
import type { ExportContext } from './export-context';
import type { ExportOptions } from './script';
import type { LayoutOptions, SavedLayout } from './layout';
import type { CharacterChoice } from './characters';
import { resolvePlay, safeFilename, sortedMdFiles } from './assembler';
import { parseCast } from './cast';
import { sceneNumberOf, toRoman, withSceneNumber } from './numbering';
import { makeRoomAfter, numberedScenes, syncPlayIndex } from './play-ops';
import ExportDialog from './components/ExportDialog.vue';
import InsertCharacter from './components/InsertCharacter.vue';
import NewPlay from './components/NewPlay.vue';
import NewScene from './components/NewScene.vue';
import RenameCharacter from './components/RenameCharacter.vue';
import SaveVersion from './components/SaveVersion.vue';
import Shortcuts from './components/Shortcuts.vue';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const nodePath = require('path') as typeof import('path');

// ---- Helpers ------------------------------------------------------------

/** Chemin absolu de la racine du vault (API privée, mais universellement utilisée). */
function vaultBasePath(app: App): string {
  return (app.vault.adapter as any).basePath as string ?? '';
}

/**
 * Ouvre le dialogue natif "Enregistrer sous" d'Electron.
 * Essaie successivement electron.remote, puis @electron/remote.
 * Retourne null si aucun n'est disponible.
 */
const FORMATS = {
  odt: { label: 'ODT', filter: 'OpenDocument Text' },
  pdf: { label: 'PDF', filter: 'Document PDF' },
};

async function showNativeSaveDialog(defaultPath: string, format: ExportFormat): Promise<string | null> {
  const tryDialog = async (dialog: any): Promise<string | null> => {
    if (!dialog?.showSaveDialog) return null;
    const result = await dialog.showSaveDialog({
      title: `Enregistrer la pièce en ${FORMATS[format].label}`,
      defaultPath,
      filters: [{ name: FORMATS[format].filter, extensions: [format] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    });
    return result.canceled ? null : result.filePath ?? null;
  };

  // Tentative 1 : electron.remote  (Obsidian < 1.0 / Electron ≤ 13)
  try {
    const { remote } = require('electron');
    const result = await tryDialog(remote?.dialog);
    if (result !== null) return result;
  } catch { /* ignore */ }

  // Tentative 2 : @electron/remote  (Obsidian ≥ 1.0 / Electron ≥ 14)
  try {
    const remote = require('@electron/remote');
    const result = await tryDialog(remote?.dialog);
    if (result !== null) return result;
  } catch { /* ignore */ }

  return null; // dialogue natif indisponible
}

/** Une erreur est signalée et la modale fermée, au lieu de rester bloquée ouverte. */
async function closeAfter(modal: Modal, action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch (e) {
    console.error('[Théâtre Writer]', e);
    new Notice(`Théâtre Writer : ${(e as Error).message}`);
  } finally {
    modal.close();
  }
}

/** Scalaire YAML : entre guillemets seulement si la syntaxe YAML l'exige. */
function yamlScalar(s: string): string {
  return /^[-?:,\[\]{}#&*!|>'"%@`\s]|: | #|\s$/.test(s) ? JSON.stringify(s) : s;
}

// ---- Fallback : sélecteur de dossier du vault ---------------------------

class VaultFolderModal extends FuzzySuggestModal<TFolder> {
  private onSelect: (folder: TFolder) => void;

  constructor(app: App, onSelect: (folder: TFolder) => void) {
    super(app);
    this.onSelect       = onSelect;
    this.setPlaceholder('Choisir un dossier dans le vault…');
  }

  getItems(): TFolder[] {
    const root    = this.app.vault.getRoot();
    const folders = this.app.vault.getAllFolders();
    return [root, ...folders].sort((a, b) => a.path.localeCompare(b.path));
  }

  getItemText(folder: TFolder): string {
    return folder.path === '/' ? '/ (racine du vault)' : folder.path;
  }

  onChooseItem(folder: TFolder): void {
    this.onSelect(folder);
  }
}

// =========================================================================
// InsertCharacterModal
// =========================================================================

export class InsertCharacterModal extends Modal {
  private vueApp: VueApp | null = null;

  constructor(app: App, private editor: Editor, private characters: CharacterChoice[]) {
    super(app);
  }

  onOpen(): void {
    this.vueApp = createApp(InsertCharacter, {
      characters: this.characters,
      onSelect: (name: string) => { this.insert(name); this.close(); },
    });
    this.vueApp.mount(this.contentEl);
  }

  private insert(name: string): void {
    const { line } = this.editor.getCursor();
    const text     = this.editor.getLine(line);
    const label    = `**${name} :** `;
    if (text.trim() === '' || text.trim() === '**') {
      this.editor.setLine(line, label);
      this.editor.setCursor({ line, ch: label.length });
    } else {
      this.editor.replaceRange(`\n\n${label}`, { line, ch: text.length });
      this.editor.setCursor({ line: line + 2, ch: label.length });
    }
  }

  onClose(): void {
    this.vueApp?.unmount();
    this.vueApp = null;
    this.contentEl.empty();
  }
}

// =========================================================================
// ExportModal  — ODT ou PDF
// =========================================================================

export type ExportFormat = 'odt' | 'pdf';

export class ExportModal extends Modal {
  private absDir: string;
  private vueApp: VueApp | null = null;

  constructor(
    app: App,
    private ctx: ExportContext,
    private format: ExportFormat,
    private initialTypography: boolean,
    private initialLayout: LayoutOptions,
    private savedLayouts: SavedLayout[],
    private onSaveLayouts: (saved: SavedLayout[]) => void,
    private onConfirm: (absolutePath: string, options: ExportOptions) => void,
  ) {
    super(app);
    const base = vaultBasePath(app);
    this.absDir = base && ctx.outputDir
      ? nodePath.join(base, ctx.outputDir)
      : base || ctx.outputDir || '';
  }

  /** Dialogue natif "Enregistrer sous", sinon fallback sélecteur de dossier vault. */
  private browse = (dir: string, name: string): Promise<{ dir: string; filename?: string } | null> => {
    return new Promise(async (resolve) => {
      const defaultPath = nodePath.join(dir || this.absDir, `${name || this.ctx.defaultFilename}.${this.format}`);
      const chosen = await showNativeSaveDialog(defaultPath, this.format);
      if (chosen) {
        resolve({ dir: nodePath.dirname(chosen), filename: nodePath.basename(chosen, `.${this.format}`) });
      } else {
        new VaultFolderModal(this.app, (folder: TFolder) => {
          const base = vaultBasePath(this.app);
          resolve({ dir: base ? nodePath.join(base, folder.path) : folder.path });
        }).open();
      }
    });
  };

  onOpen(): void {
    this.modalEl.addClass('theatre-export-modal');
    this.vueApp = createApp(ExportDialog, {
      format:            this.format,
      initialFilename:   this.ctx.defaultFilename,
      initialDir:        this.absDir,
      hasCast:           this.ctx.cast.length > 0,
      initialTypography: this.initialTypography,
      initialLayout:     this.initialLayout,
      initialSaved:      this.savedLayouts,
      onSaveLayouts:     this.onSaveLayouts,
      onBrowse:          this.browse,
      onConfirm: (absolutePath: string, options: ExportOptions) => {
        this.onConfirm(absolutePath, options);
        this.close();
      },
      onCancel: () => this.close(),
    });
    this.vueApp.mount(this.contentEl);
  }

  onClose(): void {
    this.vueApp?.unmount();
    this.vueApp = null;
    this.contentEl.empty();
  }
}

// =========================================================================
// NewPlayModal  — initialiser une nouvelle pièce
// =========================================================================

export class NewPlayModal extends Modal {
  private plugin:       TheatreWriterPlugin;
  private targetFolder: TFolder | null;
  private vueApp:       VueApp | null = null;

  /** `targetFolder` : dossier où créer la pièce (depuis le menu contextuel).
   *  Si absent, on utilise le dossier du fichier actif. */
  constructor(app: App, plugin: TheatreWriterPlugin, targetFolder: TFolder | null = null) {
    super(app);
    this.plugin       = plugin;
    this.targetFolder = targetFolder;
  }

  onOpen(): void {
    this.vueApp = createApp(NewPlay, {
      initialAuthor: this.plugin.settings.authorName,
      onConfirm: (title: string, author: string, cast: string[], nbActs: number, nbScenes: number) =>
        closeAfter(this, () => this.createPlay(title, author, cast, nbActs, nbScenes)),
      onCancel: () => this.close(),
    });
    this.vueApp.mount(this.contentEl);
  }

  private async createPlay(
    title: string,
    author: string,
    castLines: string[],
    nbActs: number,
    nbScenes: number,
  ): Promise<void> {
    const { app } = this;
    const cast = parseCast(castLines).map(m => ({ ...m, name: m.name.toLocaleUpperCase('fr-FR') }));

    let md = '';
    if (cast.length > 0) {
      const items = cast.map(m => `  - ${yamlScalar(m.description ? `${m.name}, ${m.description}` : m.name)}`);
      md += `---\npersonnages:\n${items.join('\n')}\n---\n\n`;
    }
    md += `# ${title}\n`;
    if (author) md += `\n*par ${author}*\n`;
    md += '\n---\n\n';

    const firstChar = cast[0]?.name ?? 'PERSONNAGE';

    if (nbActs === 0) {
      for (let s = 1; s <= nbScenes; s++) {
        md += `### Scène ${s}\n\n*[Didascalie d'ouverture]*\n\n**${firstChar} :** \n\n`;
      }
    } else {
      for (let a = 1; a <= nbActs; a++) {
        md += `## Acte ${toRoman(a)}\n\n`;
        for (let s = 1; s <= nbScenes; s++) {
          md += `### Scène ${s}\n\n*[Didascalie]*\n\n**${firstChar} :** \n\n`;
        }
      }
    }

    // Priorité : dossier passé au constructeur (menu contextuel)
    //            > dossier du fichier actif
    //            > racine du vault
    const activeFile = app.workspace.getActiveFile();
    const dir        = this.targetFolder?.path ?? activeFile?.parent?.path ?? '';
    const safeName   = safeFilename(title);
    let   filePath   = dir ? `${dir}/${safeName}.md` : `${safeName}.md`;

    if (app.vault.getAbstractFileByPath(filePath)) {
      filePath = filePath.replace(/\.md$/, ` (nouveau).md`);
    }

    const newFile = await app.vault.create(filePath, md);
    await app.workspace.getLeaf().openFile(newFile);
  }

  onClose(): void {
    this.vueApp?.unmount();
    this.vueApp = null;
    this.contentEl.empty();
  }
}

// =========================================================================
// NewSceneModal  — ajouter une scène dans un dossier (acte ou pièce)
// =========================================================================

export class NewSceneModal extends Modal {
  private vueApp: VueApp | null = null;
  /** Scène active et numéro qu'aura la nouvelle scène si elle est insérée juste après. */
  private after: { file: TFile; number: number } | null;

  constructor(app: App, private targetFolder: TFolder, private characters: string[]) {
    super(app);
    this.after = this.currentSceneWithFollowers();
  }

  onOpen(): void {
    this.vueApp = createApp(NewScene, {
      folderLabel:        this.targetFolder.path || '(racine du vault)',
      suggestedName:      this.suggestSceneName(),
      afterLabel:         this.after?.file.basename ?? null,
      suggestedNameAfter: this.after ? `Scène ${this.after.number}` : null,
      characters:         this.characters,
      onConfirm: (name: string, stage: string, char: string, insertAfter: boolean) =>
        closeAfter(this, () => this.create(name, stage, char, insertAfter)),
      onCancel: () => this.close(),
    });
    this.vueApp.mount(this.contentEl);
  }

  /** Scène active de ce dossier, si d'autres scènes la suivent (sinon « après » = « à la fin »). */
  private currentSceneWithFollowers(): { file: TFile; number: number } | null {
    const active = this.app.workspace.getActiveFile();
    if (!active || active.parent !== this.targetFolder) return null;
    const scenes = numberedScenes(this.targetFolder);
    const i      = scenes.indexOf(active);
    return i === -1 || i === scenes.length - 1 ? null : { file: active, number: i + 2 };
  }

  private suggestSceneName(): string {
    const nums = sortedMdFiles(this.targetFolder)
      .map(f => sceneNumberOf(f.basename) ?? 0)
      .filter(n => n > 0);
    return `Scène ${nums.length > 0 ? Math.max(...nums) + 1 : 1}`;
  }

  private async create(name: string, stage: string, char: string, insertAfter: boolean): Promise<void> {
    if (!name) return;

    if (insertAfter && this.after) {
      const n = await makeRoomAfter(this.app, this.targetFolder, this.after.file);
      name = sceneNumberOf(name) === null ? `Scène ${n} - ${name}` : withSceneNumber(name, n)!;
    }

    let md = `### ${name}\n\n`;
    if (stage) md += `*${stage}*\n\n`;
    if (char)  md += `**${char} :** `;

    const base   = this.targetFolder.path;
    let filePath = base ? `${base}/${safeFilename(name)}.md` : `${safeFilename(name)}.md`;
    if (this.app.vault.getAbstractFileByPath(filePath)) {
      filePath = filePath.replace(/\.md$/, ` (nouveau).md`);
    }

    const newFile = await this.app.vault.create(filePath, md);
    const root    = resolvePlay(this.app, newFile).root;
    if (root) await syncPlayIndex(this.app, root);
    await this.app.workspace.getLeaf().openFile(newFile);
  }

  onClose(): void {
    this.vueApp?.unmount();
    this.vueApp = null;
    this.contentEl.empty();
  }
}

// =========================================================================
// RenameCharacterModal
// =========================================================================

export class RenameCharacterModal extends Modal {
  private vueApp: VueApp | null = null;

  constructor(
    app: App,
    private characters: { name: string; count: number }[],
    private from: string,
    private to: string,
    private onRename: (from: string, to: string, alsoInText: boolean) => Promise<void>,
  ) {
    super(app);
  }

  onOpen(): void {
    this.vueApp = createApp(RenameCharacter, {
      characters:  this.characters,
      initialFrom: this.from,
      initialTo:   this.to,
      onConfirm: (from: string, to: string, alsoInText: boolean) =>
        closeAfter(this, () => this.onRename(from, to, alsoInText)),
      onCancel: () => this.close(),
    });
    this.vueApp.mount(this.contentEl);
  }

  onClose(): void {
    this.vueApp?.unmount();
    this.vueApp = null;
    this.contentEl.empty();
  }
}

// =========================================================================
// SaveVersionModal
// =========================================================================

export class SaveVersionModal extends Modal {
  private vueApp: VueApp | null = null;

  constructor(app: App, private initialLabel: string, private onSave: (label: string) => Promise<void>) {
    super(app);
  }

  onOpen(): void {
    this.vueApp = createApp(SaveVersion, {
      initialLabel: this.initialLabel,
      onConfirm:    (label: string) => closeAfter(this, () => this.onSave(label)),
      onCancel:     () => this.close(),
    });
    this.vueApp.mount(this.contentEl);
  }

  onClose(): void {
    this.vueApp?.unmount();
    this.vueApp = null;
    this.contentEl.empty();
  }
}

// =========================================================================
// ShortcutsModal  — afficher les raccourcis du plugin
// =========================================================================

export class ShortcutsModal extends Modal {
  private vueApp: VueApp | null = null;

  onOpen(): void {
    this.vueApp = createApp(Shortcuts, {
      mod: Platform.isMacOS ? '⌘' : 'Ctrl',
      onClose: () => this.close(),
    });
    this.vueApp.mount(this.contentEl);
  }

  onClose(): void {
    this.vueApp?.unmount();
    this.vueApp = null;
    this.contentEl.empty();
  }
}
