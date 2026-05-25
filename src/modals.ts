import { App, Editor, FuzzySuggestModal, Modal, Platform, TFile, TFolder } from 'obsidian';
import type TheatreWriterPlugin from './main';
import type { ExportContext, ExportOptions } from './odt-exporter';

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

  constructor(app: App, plugin: TheatreWriterPlugin, editor: Editor, file: TFile | null) {
    super(app);
    this.plugin = plugin;
    this.editor = editor;
    this.file   = file;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.createEl('h3', { text: 'Insérer une réplique' });

    const chars = this.plugin.getAllCharacters(this.file);
    if (chars.length > 0) {
      contentEl.createEl('p', { text: 'Personnages existants :', cls: 'theatre-modal-label' });
      const grid = contentEl.createEl('div', { cls: 'theatre-character-grid' });
      for (const char of chars) {
        const btn = grid.createEl('button', { text: char, cls: 'theatre-character-btn' });
        btn.addEventListener('click', () => { this.insert(char); this.close(); });
      }
    }

    contentEl.createEl('p', { text: 'Nouveau personnage :', cls: 'theatre-modal-label' });
    const row   = contentEl.createEl('div', { cls: 'theatre-input-row' });
    const input = row.createEl('input', {
      type: 'text',
      placeholder: 'NOM DU PERSONNAGE',
      cls: 'theatre-character-input',
    });
    const btn = row.createEl('button', { text: 'Insérer →', cls: 'theatre-confirm-btn' });

    const go = () => {
      const name = input.value.trim().toUpperCase();
      if (name) { this.insert(name); this.close(); }
    };
    btn.addEventListener('click', go);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    setTimeout(() => input.focus(), 50);
  }

  private insert(name: string): void {
    const { line }    = this.editor.getCursor();
    const isEmpty     = this.editor.getLine(line).trim() === '';
    const prefix      = isEmpty ? '' : '\n';
    this.editor.replaceSelection(`${prefix}**${name} :** `);
  }

  onClose(): void { this.contentEl.empty(); }
}

// =========================================================================
// ExportOdtModal
// =========================================================================

export class ExportOdtModal extends Modal {
  private ctx:       ExportContext;
  private onConfirm: (absolutePath: string, options: ExportOptions) => void;

  // État interne
  private absDir:               string;  // dossier absolu courant
  private filename:             string;  // sans extension
  private includeCharacterList: boolean; // option liste des personnages
  private includeSceneCast:     boolean; // option personnages par scène

  // Éléments DOM
  private folderEl!:   HTMLInputElement;
  private filenameEl!: HTMLInputElement;
  private previewEl!:  HTMLElement;

  constructor(
    app: App,
    ctx: ExportContext,
    onConfirm: (absolutePath: string, options: ExportOptions) => void,
  ) {
    super(app);
    this.ctx                    = ctx;
    this.onConfirm              = onConfirm;
    this.filename               = ctx.defaultFilename;
    this.includeCharacterList   = false;
    this.includeSceneCast       = false;

    const base = vaultBasePath(app);
    this.absDir = base && ctx.outputDir
      ? nodePath.join(base, ctx.outputDir)
      : base || ctx.outputDir || '';
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.createEl('h3', { text: 'Exporter en ODT' });

    // ---- Nom du fichier --------------------------------------------------
    contentEl.createEl('p', { text: 'Nom du fichier :', cls: 'theatre-modal-label' });
    const nameRow = contentEl.createEl('div', { cls: 'theatre-input-row' });
    this.filenameEl = nameRow.createEl('input', {
      type: 'text',
      cls: 'theatre-character-input theatre-filename-input',
    });
    this.filenameEl.value = this.filename;
    nameRow.createEl('span', { text: '.odt', cls: 'theatre-ext-label' });

    this.filenameEl.addEventListener('input', () => {
      this.filename = this.filenameEl.value.trim();
      this.refreshPreview();
    });

    // ---- Emplacement -----------------------------------------------------
    contentEl.createEl('p', { text: 'Emplacement :', cls: 'theatre-modal-label' });
    const folderRow = contentEl.createEl('div', { cls: 'theatre-input-row' });

    this.folderEl = folderRow.createEl('input', {
      type: 'text',
      cls: 'theatre-character-input theatre-folder-input',
    });
    this.folderEl.value = this.absDir;
    this.folderEl.addEventListener('input', () => {
      this.absDir = this.folderEl.value.trim();
      this.refreshPreview();
    });

    const browseBtn = folderRow.createEl('button', { text: 'Parcourir…', cls: 'theatre-browse-btn' });
    browseBtn.addEventListener('click', () => this.browse());

    // ---- Aperçu chemin complet -------------------------------------------
    this.previewEl = contentEl.createEl('p', { cls: 'theatre-path-preview' });
    this.refreshPreview();

    // ---- Options d'export -----------------------------------------------
    contentEl.createEl('p', { text: 'Options :', cls: 'theatre-modal-label' });
    const optionsDiv = contentEl.createEl('div', { cls: 'theatre-options-section' });

    // Checkbox : liste des personnages
    const charListLabel = optionsDiv.createEl('label', { cls: 'theatre-option-label' });
    const charListCheckbox = charListLabel.createEl('input', { type: 'checkbox' });
    charListCheckbox.checked = this.includeCharacterList;
    charListLabel.appendText(' Inclure la liste des personnages après le titre');

    // Sous-option : ordre de la liste (n'apparaît que si la checkbox est cochée)
    const orderDiv = optionsDiv.createEl('div', { cls: 'theatre-option-sub' });
    if (!this.includeCharacterList) orderDiv.style.display = 'none';

    const makeRadio = (value: string, label: string, checked: boolean): HTMLInputElement => {
      const lbl = orderDiv.createEl('label', { cls: 'theatre-option-label' });
      const radio = lbl.createEl('input', { type: 'radio' });
      radio.name    = 'charListOrder';
      radio.value   = value;
      radio.checked = checked;
      lbl.appendText(` ${label}`);
      return radio;
    };

    const radioAppearance = makeRadio('appearance', "Ordre d'apparition",     true);
    const radioLines      = makeRadio('lines',      'Par nombre de répliques (décroissant)', false);

    charListCheckbox.addEventListener('change', () => {
      this.includeCharacterList = charListCheckbox.checked;
      orderDiv.style.display = this.includeCharacterList ? '' : 'none';
    });

    radioAppearance.addEventListener('change', () => { /* valeur lue à la confirmation */ });
    radioLines     .addEventListener('change', () => { /* valeur lue à la confirmation */ });

    // Checkbox : personnages présents au début de chaque scène
    const sceneCastLabel = optionsDiv.createEl('label', { cls: 'theatre-option-label' });
    const sceneCastCheckbox = sceneCastLabel.createEl('input', { type: 'checkbox' });
    sceneCastCheckbox.checked = this.includeSceneCast;
    sceneCastLabel.appendText(' Personnages présents au début de chaque scène');
    sceneCastCheckbox.addEventListener('change', () => {
      this.includeSceneCast = sceneCastCheckbox.checked;
    });

    // ---- Boutons ---------------------------------------------------------
    const btnRow    = contentEl.createEl('div', { cls: 'theatre-btn-row' });
    const cancelBtn = btnRow.createEl('button', { text: 'Annuler',    cls: 'theatre-cancel-btn'  });
    const exportBtn = btnRow.createEl('button', { text: 'Exporter →', cls: 'theatre-confirm-btn' });

    const go = () => {
      const name = this.filenameEl.value.trim();
      const dir  = this.folderEl.value.trim();
      if (!name || !dir) { this.filenameEl.focus(); return; }
      this.onConfirm(nodePath.join(dir, name), {
        includeCharacterList: this.includeCharacterList,
        characterListOrder:   radioLines.checked ? 'lines' : 'appearance',
        includeSceneCast:     this.includeSceneCast,
      });
      this.close();
    };

    exportBtn.addEventListener('click', go);
    cancelBtn.addEventListener('click', () => this.close());
    this.filenameEl.addEventListener('keydown', e => {
      if (e.key === 'Enter')  go();
      if (e.key === 'Escape') this.close();
    });

    setTimeout(() => { this.filenameEl.focus(); this.filenameEl.select(); }, 50);
  }

  // ---- Dialogue natif ou fallback vault ----------------------------------

  private async browse(): Promise<void> {
    const defaultPath = nodePath.join(
      this.folderEl.value.trim() || this.absDir,
      (this.filenameEl.value.trim() || this.filename) + '.odt',
    );

    const chosen = await showNativeSaveDialog(defaultPath);

    if (chosen) {
      // Dialogue natif : met à jour dossier ET nom
      this.absDir   = nodePath.dirname(chosen);
      this.filename = nodePath.basename(chosen, '.odt');
      this.folderEl.value   = this.absDir;
      this.filenameEl.value = this.filename;
    } else {
      // Fallback : sélecteur de dossier dans le vault
      new VaultFolderModal(this.app, (folder: TFolder) => {
        const base    = vaultBasePath(this.app);
        this.absDir   = base ? nodePath.join(base, folder.path) : folder.path;
        this.folderEl.value = this.absDir;
        this.refreshPreview();
      }).open();
    }

    this.refreshPreview();
  }

  // ---- Aperçu ----------------------------------------------------------

  private refreshPreview(): void {
    const dir  = this.folderEl?.value.trim()   || this.absDir;
    const name = this.filenameEl?.value.trim() || this.filename;
    const full = name ? nodePath.join(dir, name + '.odt') : dir;
    this.previewEl.textContent = full;
  }

  onClose(): void { this.contentEl.empty(); }
}

// =========================================================================
// NewPlayModal  — initialiser une nouvelle pièce
// =========================================================================

export class NewPlayModal extends Modal {
  private plugin:       TheatreWriterPlugin;
  private targetFolder: TFolder | null;

  /** `targetFolder` : dossier où créer la pièce (depuis le menu contextuel).
   *  Si absent, on utilise le dossier du fichier actif. */
  constructor(app: App, plugin: TheatreWriterPlugin, targetFolder: TFolder | null = null) {
    super(app);
    this.plugin       = plugin;
    this.targetFolder = targetFolder;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.createEl('h3', { text: 'Nouvelle pièce de théâtre' });

    // ---- Titre ----------------------------------------------------------
    contentEl.createEl('p', { text: 'Titre *', cls: 'theatre-modal-label' });
    const titleInput = contentEl.createEl('input', {
      type: 'text',
      placeholder: 'Ex : Les silences',
      cls: 'theatre-character-input theatre-filename-input',
      attr: { style: 'width:100%;box-sizing:border-box' },
    });

    // ---- Auteur ---------------------------------------------------------
    contentEl.createEl('p', { text: 'Auteur', cls: 'theatre-modal-label' });
    const authorInput = contentEl.createEl('input', {
      type: 'text',
      placeholder: 'Votre nom',
      cls: 'theatre-character-input theatre-filename-input',
      attr: { style: 'width:100%;box-sizing:border-box' },
    });
    authorInput.value = this.plugin.settings.authorName;

    // ---- Personnages ----------------------------------------------------
    contentEl.createEl('p', { text: 'Personnages (un par ligne)', cls: 'theatre-modal-label' });
    const charsInput = contentEl.createEl('textarea', {
      placeholder: 'ALICE\nBOB\nCHARLIE',
      cls: 'theatre-textarea',
    });

    // ---- Actes / scènes -------------------------------------------------
    const grid = contentEl.createEl('div', { cls: 'theatre-init-grid' });

    const actGroup = grid.createEl('div');
    actGroup.createEl('p', { text: 'Actes (0 = sans acte)', cls: 'theatre-modal-label' });
    const actInput = actGroup.createEl('input', {
      type: 'number',
      cls: 'theatre-number-input',
      attr: { min: '0', max: '10', value: '1' },
    });

    const sceneGroup = grid.createEl('div');
    sceneGroup.createEl('p', { text: 'Scènes par acte', cls: 'theatre-modal-label' });
    const sceneInput = sceneGroup.createEl('input', {
      type: 'number',
      cls: 'theatre-number-input',
      attr: { min: '1', max: '20', value: '1' },
    });

    // ---- Boutons --------------------------------------------------------
    const btnRow = contentEl.createEl('div', { cls: 'theatre-btn-row' });
    btnRow.createEl('button', { text: 'Annuler', cls: 'theatre-cancel-btn' })
      .addEventListener('click', () => this.close());
    const createBtn = btnRow.createEl('button', { text: 'Créer →', cls: 'theatre-confirm-btn' });

    const go = async () => {
      const title = titleInput.value.trim();
      if (!title) { titleInput.focus(); titleInput.style.borderColor = 'var(--color-red)'; return; }
      const author  = authorInput.value.trim();
      const chars   = charsInput.value.split('\n').map(s => s.trim().toUpperCase()).filter(Boolean);
      const nbActs  = Math.max(0, parseInt(actInput.value)   || 0);
      const nbScene = Math.max(1, parseInt(sceneInput.value) || 1);
      await this.createPlay(title, author, chars, nbActs, nbScene);
      this.close();
    };

    createBtn.addEventListener('click', go);
    titleInput.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    setTimeout(() => titleInput.focus(), 50);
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

  onClose(): void { this.contentEl.empty(); }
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

  constructor(app: App, plugin: TheatreWriterPlugin, targetFolder: TFolder) {
    super(app);
    this.plugin       = plugin;
    this.targetFolder = targetFolder;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.createEl('h3', { text: 'Nouvelle scène' });

    // Dossier de destination
    contentEl.createEl('p', {
      text: `Dans : ${this.targetFolder.path || '(racine du vault)'}`,
      cls: 'theatre-save-hint',
    });

    // ---- Nom de la scène ------------------------------------------------
    contentEl.createEl('p', { text: 'Nom de la scène *', cls: 'theatre-modal-label' });
    const nameInput = contentEl.createEl('input', {
      type: 'text',
      cls: 'theatre-character-input theatre-filename-input',
      attr: { style: 'width:100%;box-sizing:border-box' },
    });
    nameInput.value = this.suggestSceneName();

    // ---- Didascalie d'ouverture -----------------------------------------
    contentEl.createEl('p', { text: "Didascalie d'ouverture", cls: 'theatre-modal-label' });
    const stageInput = contentEl.createEl('input', {
      type: 'text',
      placeholder: 'Ex : Le rideau se lève. La scène est vide.',
      cls: 'theatre-character-input theatre-filename-input',
      attr: { style: 'width:100%;box-sizing:border-box' },
    });

    // ---- Premier personnage (depuis la liste connue) --------------------
    const chars = this.plugin.getAllCharacters(this.app.workspace.getActiveFile());
    if (chars.length > 0) {
      contentEl.createEl('p', { text: 'Premier personnage', cls: 'theatre-modal-label' });
      const charGrid = contentEl.createEl('div', { cls: 'theatre-character-grid' });
      let selectedChar = '';

      // Bouton "aucun"
      const noneBtn = charGrid.createEl('button', {
        text: '—',
        cls: 'theatre-character-btn theatre-char-selected',
        attr: { title: 'Aucun' },
      });

      const charBtns: HTMLButtonElement[] = [noneBtn];

      noneBtn.addEventListener('click', () => {
        selectedChar = '';
        charBtns.forEach(b => b.removeClass('theatre-char-selected'));
        noneBtn.addClass('theatre-char-selected');
      });

      for (const char of chars) {
        const btn = charGrid.createEl('button', { text: char, cls: 'theatre-character-btn' });
        charBtns.push(btn);
        btn.addEventListener('click', () => {
          selectedChar = char;
          charBtns.forEach(b => b.removeClass('theatre-char-selected'));
          btn.addClass('theatre-char-selected');
        });
      }

      // ---- Boutons -------------------------------------------------------
      const btnRow = contentEl.createEl('div', { cls: 'theatre-btn-row' });
      btnRow.createEl('button', { text: 'Annuler', cls: 'theatre-cancel-btn' })
        .addEventListener('click', () => this.close());
      btnRow.createEl('button', { text: 'Créer →', cls: 'theatre-confirm-btn' })
        .addEventListener('click', async () => {
          await this.create(nameInput.value.trim(), stageInput.value.trim(), selectedChar);
          this.close();
        });

      nameInput.addEventListener('keydown', async e => {
        if (e.key !== 'Enter') return;
        await this.create(nameInput.value.trim(), stageInput.value.trim(), selectedChar);
        this.close();
      });
    } else {
      // Pas de personnages connus → juste les boutons
      const btnRow = contentEl.createEl('div', { cls: 'theatre-btn-row' });
      btnRow.createEl('button', { text: 'Annuler', cls: 'theatre-cancel-btn' })
        .addEventListener('click', () => this.close());
      btnRow.createEl('button', { text: 'Créer →', cls: 'theatre-confirm-btn' })
        .addEventListener('click', async () => {
          await this.create(nameInput.value.trim(), stageInput.value.trim(), '');
          this.close();
        });

      nameInput.addEventListener('keydown', async e => {
        if (e.key !== 'Enter') return;
        await this.create(nameInput.value.trim(), stageInput.value.trim(), '');
        this.close();
      });
    }

    setTimeout(() => { nameInput.focus(); nameInput.select(); }, 50);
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

  onClose(): void { this.contentEl.empty(); }
}

// =========================================================================
// ShortcutsModal  — afficher les raccourcis du plugin
// =========================================================================

interface ShortcutEntry {
  keys:  string[];   // touches à afficher sous forme de <kbd>
  label: string;     // description
}

interface ShortcutSection {
  title:   string;
  entries: ShortcutEntry[];
}

export class ShortcutsModal extends Modal {
  onOpen(): void {
    const { contentEl } = this;
    contentEl.createEl('h3', { text: '🎭 Raccourcis Théâtre Writer' });

    const mod = Platform.isMacOS ? '⌘' : 'Ctrl';

    const sections: ShortcutSection[] = [
      {
        title: 'Raccourcis clavier',
        entries: [
          { keys: [mod, 'Shift', 'R'], label: 'Insérer une réplique (palette de personnages)' },
          { keys: [mod, 'Shift', 'D'], label: 'Insérer / encadrer une didascalie' },
          { keys: ['Entrée'],          label: 'En fin de réplique → nouvelle réplique (autocomplétion)' },
        ],
      },
      {
        title: 'Saisie intelligente',
        entries: [
          { keys: ['**'],  label: 'En début de ligne → autocomplétion des personnages' },
        ],
      },
      {
        title: `Palette de commandes (${mod}+P)`,
        entries: [
          { keys: ['nouvelle pièce'],  label: 'Initialiser une nouvelle pièce' },
          { keys: ['nouvelle scène'],  label: 'Ajouter une scène dans l\'acte courant' },
          { keys: ['statistiques'],    label: 'Ouvrir le panneau des répliques par personnage' },
          { keys: ['découper'],        label: 'Découper la pièce en dossiers / fichiers' },
          { keys: ['exporter odt'],    label: 'Exporter la pièce en fichier .odt' },
          { keys: ['raccourcis'],      label: 'Afficher cette fenêtre' },
        ],
      },
    ];

    for (const section of sections) {
      contentEl.createEl('h4', { text: section.title, cls: 'theatre-shortcuts-section' });
      const table = contentEl.createEl('table', { cls: 'theatre-shortcuts-table' });
      const tbody = table.createEl('tbody');

      for (const entry of section.entries) {
        const row   = tbody.createEl('tr');
        const keyTd = row.createEl('td', { cls: 'theatre-shortcuts-keys' });

        entry.keys.forEach((k, i) => {
          if (i > 0) keyTd.appendText('+');
          keyTd.createEl('kbd', { text: k, cls: 'theatre-kbd' });
        });

        row.createEl('td', { text: entry.label, cls: 'theatre-shortcuts-label' });
      }
    }

    const closeBtn = contentEl.createEl('button', {
      text: 'Fermer',
      cls: 'theatre-confirm-btn',
      attr: { style: 'margin-top:1.2em;float:right' },
    });
    closeBtn.addEventListener('click', () => this.close());
  }

  onClose(): void { this.contentEl.empty(); }
}
