import { App, Editor, FuzzySuggestModal, Modal, Platform, TFile, TFolder } from 'obsidian';
import { createApp, type App as VueApp } from 'vue';
import type TheatreWriterPlugin from './main';
import type { ExportContext, ExportOptions } from './odt-exporter';
import ExportOdt from './components/ExportOdt.vue';
import InsertCharacter from './components/InsertCharacter.vue';
import NewPlay from './components/NewPlay.vue';
import NewScene from './components/NewScene.vue';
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
async function showNativeSaveDialog(defaultPath: string): Promise<string | null> {
  const tryDialog = async (dialog: any): Promise<string | null> => {
    if (!dialog?.showSaveDialog) return null;
    const result = await dialog.showSaveDialog({
      title: 'Enregistrer la pièce en ODT',
      defaultPath,
      filters: [{ name: 'OpenDocument Text', extensions: ['odt'] }],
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

// ---- Fallback : sélecteur de dossier du vault ---------------------------

class VaultFolderModal extends FuzzySuggestModal<TFolder> {
  private onSelect: (folder: TFolder) => void;

  constructor(app: App, onSelect: (folder: TFolder) => void) {
    super(app);
    this.onSelect       = onSelect;
    this.setPlaceholder('Choisir un dossier dans le vault…');
  }

  getItems(): TFolder[] {
    // Racine + tous les sous-dossiers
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
  private plugin: TheatreWriterPlugin;
  private editor: Editor;
  private file: TFile | null;
  private vueApp: VueApp | null = null;

  constructor(app: App, plugin: TheatreWriterPlugin, editor: Editor, file: TFile | null) {
    super(app);
    this.plugin = plugin;
    this.editor = editor;
    this.file   = file;
  }

  onOpen(): void {
    this.vueApp = createApp(InsertCharacter, {
      characters: this.plugin.getAllCharacters(this.file),
      onSelect: (name: string) => { this.insert(name); this.close(); },
    });
    this.vueApp.mount(this.contentEl);
  }

  private insert(name: string): void {
    const { line }    = this.editor.getCursor();
    const isEmpty     = this.editor.getLine(line).trim() === '';
    const prefix      = isEmpty ? '' : '\n';
    this.editor.replaceSelection(`${prefix}**${name} :** `);
  }

  onClose(): void {
    this.vueApp?.unmount();
    this.vueApp = null;
    this.contentEl.empty();
  }
}

// =========================================================================
// ExportOdtModal
// =========================================================================

export class ExportOdtModal extends Modal {
  private ctx:       ExportContext;
  private onConfirm: (absolutePath: string, options: ExportOptions) => void;
  private absDir:    string;
  private vueApp:    VueApp | null = null;

  constructor(
    app: App,
    ctx: ExportContext,
    onConfirm: (absolutePath: string, options: ExportOptions) => void,
  ) {
    super(app);
    this.ctx       = ctx;
    this.onConfirm = onConfirm;

    const base = vaultBasePath(app);
    this.absDir = base && ctx.outputDir
      ? nodePath.join(base, ctx.outputDir)
      : base || ctx.outputDir || '';
  }

  /** Dialogue natif "Enregistrer sous", sinon fallback sélecteur de dossier vault. */
  private browse = (dir: string, name: string): Promise<{ dir: string; filename?: string } | null> => {
    return new Promise(async (resolve) => {
      const defaultPath = nodePath.join(dir || this.absDir, (name || this.ctx.defaultFilename) + '.odt');
      const chosen = await showNativeSaveDialog(defaultPath);
      if (chosen) {
        resolve({ dir: nodePath.dirname(chosen), filename: nodePath.basename(chosen, '.odt') });
      } else {
        new VaultFolderModal(this.app, (folder: TFolder) => {
          const base = vaultBasePath(this.app);
          resolve({ dir: base ? nodePath.join(base, folder.path) : folder.path });
        }).open();
      }
    });
  };

  onOpen(): void {
    this.vueApp = createApp(ExportOdt, {
      initialFilename: this.ctx.defaultFilename,
      initialDir:      this.absDir,
      onBrowse:        this.browse,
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
      onConfirm: async (title: string, author: string, chars: string[], nbActs: number, nbScenes: number) => {
        await this.createPlay(title, author, chars, nbActs, nbScenes);
        this.close();
      },
      onCancel: () => this.close(),
    });
    this.vueApp.mount(this.contentEl);
  }

  private async createPlay(
    title: string,
    author: string,
    chars: string[],
    nbActs: number,
    nbScenes: number,
  ): Promise<void> {
    const { app, plugin } = this;

    // Mémorise les nouveaux personnages dans les paramètres
    if (chars.length > 0) {
      plugin.settings.characters = [...new Set([...plugin.settings.characters, ...chars])];
      await plugin.saveSettings();
    }

    // ---- Génère le contenu Markdown -------------------------------------
    let md = `# ${title}\n`;
    if (author) md += `\n*par ${author}*\n`;
    md += '\n---\n\n';

    const firstChar = chars[0] ?? 'PERSONNAGE';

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

    // ---- Crée le fichier dans le dossier cible -------------------------
    // Priorité : dossier passé au constructeur (menu contextuel)
    //            > dossier du fichier actif
    //            > racine du vault
    const activeFile = app.workspace.getActiveFile();
    const dir        = this.targetFolder?.path ?? activeFile?.parent?.path ?? '';
    const safeName   = title.replace(/[\\/:*?"<>|#\[\]]/g, '-').trim();
    let   filePath   = dir ? `${dir}/${safeName}.md` : `${safeName}.md`;

    // Évite d'écraser un fichier existant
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

function toRoman(n: number): string {
  const map: [number, string][] = [[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
  let r = '', rem = n;
  for (const [v, s] of map) { while (rem >= v) { r += s; rem -= v; } }
  return r || String(n);
}

// =========================================================================
// NewSceneModal  — ajouter une scène dans un dossier (acte ou pièce)
// =========================================================================

export class NewSceneModal extends Modal {
  private plugin:       TheatreWriterPlugin;
  private targetFolder: TFolder;
  private vueApp:       VueApp | null = null;

  constructor(app: App, plugin: TheatreWriterPlugin, targetFolder: TFolder) {
    super(app);
    this.plugin       = plugin;
    this.targetFolder = targetFolder;
  }

  onOpen(): void {
    this.vueApp = createApp(NewScene, {
      folderLabel:   this.targetFolder.path || '(racine du vault)',
      suggestedName: this.suggestSceneName(),
      characters:    this.plugin.getAllCharacters(this.app.workspace.getActiveFile()),
      onConfirm: async (name: string, stage: string, char: string) => {
        await this.create(name, stage, char);
        this.close();
      },
      onCancel: () => this.close(),
    });
    this.vueApp.mount(this.contentEl);
  }

  // ---- Nom suggéré -------------------------------------------------------

  private suggestSceneName(): string {
    // Cherche le plus grand numéro parmi les fichiers existants du dossier
    const mdFiles = this.targetFolder.children
      .filter((c): c is TFile => c instanceof TFile && c.extension === 'md' && c.name !== 'index.md');

    const nums = mdFiles
      .map(f => { const m = f.basename.match(/\d+/); return m ? parseInt(m[0]) : 0; })
      .filter(n => n > 0);

    const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
    return `Scène ${next}`;
  }

  // ---- Création du fichier -----------------------------------------------

  private async create(name: string, stage: string, char: string): Promise<void> {
    if (!name) return;

    // ---- Contenu du fichier scène --------------------------------------
    let md = `### ${name}\n\n`;
    if (stage) md += `*${stage}*\n\n`;
    if (char)  md += `**${char} :** `;

    // ---- Chemin du fichier ---------------------------------------------
    const safeName = name.replace(/[\\/:*?"<>|#\[\]]/g, '-').trim();
    const base     = this.targetFolder.path;
    let   filePath = base ? `${base}/${safeName}.md` : `${safeName}.md`;

    if (this.app.vault.getAbstractFileByPath(filePath)) {
      filePath = filePath.replace(/\.md$/, ` (nouveau).md`);
    }

    const newFile = await this.app.vault.create(filePath, md);

    await this.app.workspace.getLeaf().openFile(newFile);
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
