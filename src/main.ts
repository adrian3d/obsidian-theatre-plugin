import {
  App, Editor, MarkdownView, Menu, Notice, Plugin, PluginSettingTab, Setting, TFile, TFolder, debounce,
} from 'obsidian';
import type { Extension } from '@codemirror/state';

import { TheatreSettings, DEFAULT_SETTINGS } from './types';
import { CHARACTER_RE, NAME_LABEL_RE } from './parser';
import { findSuspiciousNames, hueFor } from './cast';
import { CharacterIndex } from './characters';
import { resolvePlay, sortedMdFiles } from './assembler';
import { TheatreStatsView, STATS_VIEW_TYPE } from './stats-view';
import { PlayReaderView, READER_VIEW_TYPE } from './reader-view';
import { PresenceView, PRESENCE_VIEW_TYPE } from './presence-view';
import { VersionDiffView, VERSION_VIEW_TYPE } from './version-view';
import { VersionPickerModal, listVersions, saveVersion } from './versions';
import { CharacterSuggest } from './character-suggest';
import { StageSuggest } from './stage-suggest';
import {
  InsertCharacterModal, ExportModal, NewPlayModal, NewSceneModal, RenameCharacterModal, SaveVersionModal, ShortcutsModal,
  type ExportFormat,
} from './modals';
import { splitPlayIntoFiles } from './splitter';
import { prepareExport } from './export-context';
import { writeOdt } from './odt-exporter';
import { writePdf } from './pdf-exporter';
import { normalizeLayout, type SavedLayout } from './layout';
import { buildEditorExtensions } from './editor';
import { TheatreStatusBar } from './status-bar';
import { SceneSuggestModal, sceneTargets, stepScene } from './navigation';
import { insertNumberedScene, insertStageDirection, renumberInEditor } from './editor-commands';
import { renameCharacterInPlay, renumberSplitScenes } from './play-ops';
import { CharacterPickerModal, openCharacterSheet } from './character-sheets';
import { WritingTracker, pruneLog } from './writing-log';

export default class TheatreWriterPlugin extends Plugin {
  settings: TheatreSettings = { ...DEFAULT_SETTINGS };
  characters!: CharacterIndex;
  statusBar: TheatreStatusBar | null = null;
  writing!: WritingTracker;
  private editorExtensions: Extension[] = [];

  // ---- Lifecycle -------------------------------------------------------

  async onload() {
    await this.loadSettings();
    this.characters = new CharacterIndex(this.app, () => this.settings);
    this.settings.writingLog = pruneLog(this.settings.writingLog);
    this.writing = new WritingTracker(() => this.settings.writingLog, debounce(() => void this.saveSettings(), 5000, true));

    this.registerView(STATS_VIEW_TYPE, leaf => new TheatreStatsView(leaf, this));
    this.registerView(READER_VIEW_TYPE, leaf => new PlayReaderView(leaf));
    this.registerView(PRESENCE_VIEW_TYPE, leaf => new PresenceView(leaf, this));
    this.registerView(VERSION_VIEW_TYPE, leaf => new VersionDiffView(leaf));

    // Mode lecture, vue de relecture et aperçus ; l'éditeur est mis en forme par les extensions CodeMirror.
    this.registerMarkdownPostProcessor((el, ctx) => this.processMarkdown(el, ctx.sourcePath));
    this.registerEditorSuggest(new CharacterSuggest(this.app, this));
    this.registerEditorSuggest(new StageSuggest(this.app, this));

    this.editorExtensions.push(...buildEditorExtensions(this));
    this.registerEditorExtension(this.editorExtensions);

    this.statusBar = new TheatreStatusBar(this, this.addStatusBarItem());

    this.registerCommands();
    this.addRibbonIcon('scroll-text', 'Théâtre Writer', () => this.activateStatsView());
    this.registerMenus();

    const refreshStatsSoon = debounce(() => void this.refreshStatsViews(), 800, true);
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => {
      void this.refreshStatsViews();
      this.statusBar?.request();
    }));
    this.registerEvent(this.app.workspace.on('editor-change', () => refreshStatsSoon()));
    this.registerEvent(this.app.vault.on('delete', f => this.characters.forget(f.path)));
    this.registerEvent(this.app.vault.on('rename', (_f, oldPath) => this.characters.forget(oldPath)));

    this.addSettingTab(new TheatreSettingTab(this.app, this));
  }

  onunload() {
    this.app.workspace.detachLeavesOfType(STATS_VIEW_TYPE);
  }

  // ---- Commandes --------------------------------------------------------

  private registerCommands(): void {
    this.addCommand({
      id: 'new-play',
      name: 'Nouvelle pièce…',
      callback: () => new NewPlayModal(this.app, this).open(),
    });

    this.addCommand({
      id: 'new-scene',
      name: 'Nouvelle scène…',
      checkCallback: (checking: boolean) => {
        const folder = this.app.workspace.getActiveFile()?.parent;
        if (!folder || folder.isRoot()) return false;
        if (!checking) void this.openNewScene(folder);
        return true;
      },
    });

    this.addCommand({
      id: 'insert-character-line',
      name: 'Insérer une réplique',
      hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'r' }],
      editorCallback: (editor: Editor, view) => void this.openInsertCharacter(editor, view.file),
    });

    this.addCommand({
      id: 'insert-stage-direction',
      name: 'Insérer une didascalie',
      hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'd' }],
      editorCallback: (editor: Editor) => insertStageDirection(editor),
    });

    this.addCommand({
      id: 'insert-scene',
      name: 'Insérer une scène numérotée',
      editorCallback: (editor: Editor) => insertNumberedScene(editor),
    });

    // Pièce découpée : renuméroter les fichiers ne demande pas d'éditeur, d'où le mode lecture accepté.
    this.addCommand({
      id: 'renumber',
      name: 'Renuméroter les actes et scènes',
      checkCallback: (checking: boolean) => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (!view?.file) return false;
        const root = resolvePlay(this.app, view.file).root;
        if (!root && view.getMode() !== 'source') return false;
        if (!checking) void this.renumber(view, root);
        return true;
      },
    });

    for (const [id, name, direction] of [
      ['next-scene', 'Scène suivante', 1],
      ['previous-scene', 'Scène précédente', -1],
    ] as const) {
      this.addCommand({
        id,
        name,
        checkCallback: (checking: boolean) => {
          const view = this.app.workspace.getActiveViewOfType(MarkdownView);
          if (!view?.file) return false;
          if (!checking) void stepScene(this.app, view, direction);
          return true;
        },
      });
    }

    this.addCommand({
      id: 'go-to-scene',
      name: 'Aller à la scène…',
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== 'md') return false;
        if (!checking) {
          const view    = this.app.workspace.getActiveViewOfType(MarkdownView);
          const content = view?.file?.path === file.path ? view.editor.getValue() : null;
          new SceneSuggestModal(this.app, sceneTargets(this.app, file, content)).open();
        }
        return true;
      },
    });

    this.addCommand({
      id: 'read-play',
      name: 'Relire la pièce entière',
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== 'md') return false;
        if (!checking) void this.openPlayView(READER_VIEW_TYPE, file);
        return true;
      },
    });

    this.addCommand({
      id: 'presence-table',
      name: 'Tableau de présence',
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== 'md') return false;
        if (!checking) void this.openPlayView(PRESENCE_VIEW_TYPE, file);
        return true;
      },
    });

    this.addCommand({
      id: 'rename-character',
      name: 'Renommer un personnage…',
      checkCallback: (checking: boolean) => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (!view?.file) return false;
        if (!checking) void this.openRenameCharacter(view.file, view.editor.getValue(), null);
        return true;
      },
    });

    this.addCommand({
      id: 'character-sheet',
      name: 'Fiche du personnage…',
      checkCallback: (checking: boolean) => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (!view?.file) return false;
        if (!checking) void this.openSheetFromView(view);
        return true;
      },
    });

    this.addCommand({
      id: 'save-version',
      name: 'Enregistrer une version de la pièce…',
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== 'md') return false;
        if (!checking) {
          const today = new Date().toLocaleDateString('fr-FR', { dateStyle: 'long' });
          new SaveVersionModal(this.app, `Version du ${today}`, async label => {
            const version = await saveVersion(this.app, file, label);
            new Notice(`Version « ${label} » enregistrée : ${version.path}`);
          }).open();
        }
        return true;
      },
    });

    this.addCommand({
      id: 'compare-version',
      name: 'Comparer avec une version…',
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== 'md') return false;
        if (!checking) {
          const versions = listVersions(this.app, file);
          if (versions.length === 0) {
            new Notice('Aucune version enregistrée pour cette pièce.');
            return true;
          }
          new VersionPickerModal(this.app, versions, v => void this.app.workspace.getLeaf('tab').setViewState({
            type: VERSION_VIEW_TYPE, active: true, state: { file: file.path, version: v.file.path },
          })).open();
        }
        return true;
      },
    });

    this.addCommand({
      id: 'show-stats',
      name: 'Afficher les statistiques',
      callback: () => this.activateStatsView(),
    });

    this.addCommand({
      id: 'split-into-files',
      name: 'Découper en actes/scènes (dossiers + fichiers)',
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file) return false;
        if (!checking) splitPlayIntoFiles(this.app, file);
        return true;
      },
    });

    for (const format of ['odt', 'pdf'] as const) {
      this.addCommand({
        id: `export-${format}`,
        name: `Exporter en ${format.toUpperCase()}…`,
        checkCallback: (checking: boolean) => {
          const file = this.app.workspace.getActiveFile();
          if (!file || file.extension !== 'md') return false;
          if (!checking) void this.openExport(file, format);
          return true;
        },
      });
    }

    this.addCommand({
      id: 'show-shortcuts',
      name: 'Afficher les raccourcis',
      callback: () => new ShortcutsModal(this.app).open(),
    });
  }

  private registerMenus(): void {
    this.registerEvent(
      this.app.workspace.on('file-menu', (menu: Menu, file) => {
        if (!(file instanceof TFolder)) return;

        menu.addItem(item =>
          item
            .setTitle('Nouvelle pièce…')
            .setIcon('scroll-text')
            .onClick(() => new NewPlayModal(this.app, this, file).open())
        );

        if (!file.isRoot()) {
          menu.addItem(item =>
            item
              .setTitle('Nouvelle scène…')
              .setIcon('file-plus')
              .onClick(() => void this.openNewScene(file))
          );
        }
      }),
    );

    this.registerEvent(
      this.app.workspace.on('editor-menu', (menu: Menu, editor: Editor, info) => {
        const file = info.file;
        const m    = editor.getLine(editor.getCursor().line).trim().match(CHARACTER_RE);
        if (!file || !m) return;
        const name = m[1].trim();
        menu.addItem(item =>
          item
            .setTitle(`Fiche de ${name}`)
            .setIcon('user')
            .onClick(() => void openCharacterSheet(this.app, file, name))
        );
        menu.addItem(item =>
          item
            .setTitle(`Renommer le personnage ${name}…`)
            .setIcon('pencil')
            .onClick(() => void this.openRenameCharacter(file, editor.getValue(), name))
        );
      }),
    );
  }

  // ---- Actions ------------------------------------------------------------

  private async openInsertCharacter(editor: Editor, file: TFile | null): Promise<void> {
    const choices = file ? await this.characters.choices(file, editor.getValue(), editor.getCursor().line) : [];
    new InsertCharacterModal(this.app, editor, choices).open();
  }

  async openNewScene(folder: TFolder): Promise<void> {
    const active = this.app.workspace.getActiveFile();
    const anchor = active?.parent === folder ? active : sortedMdFiles(folder)[0] ?? active;
    const names  = anchor ? (await this.characters.playCast(anchor)).names : [];
    new NewSceneModal(this.app, folder, names).open();
  }

  private async openRenameCharacter(file: TFile, content: string, from: string | null): Promise<void> {
    const cast       = await this.characters.playCast(file, content);
    const characters = [...cast.counts].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
    for (const m of cast.cast) {
      if (!cast.counts.has(m.name)) characters.push({ name: m.name, count: 0 });
    }
    if (characters.length === 0) {
      new Notice('Aucun personnage dans cette pièce.');
      return;
    }
    const suggestion = from ? findSuspiciousNames(cast.counts, cast.cast).get(from)?.suggestion : undefined;

    new RenameCharacterModal(this.app, characters, from ?? '', suggestion ?? '', async (oldName, newName, alsoInText) => {
      const summary = await renameCharacterInPlay(this.app, this.settings, file, oldName, newName, alsoInText);
      await this.saveSettings();
      new Notice(`${oldName} → ${newName} : ${summary.labels} réplique(s) et ${summary.mentions} mention(s) `
        + `dans ${summary.files} fichier(s).`);
    }).open();
  }

  /** Personnage de la réplique sous le curseur, sinon choix dans la pièce. */
  private async openSheetFromView(view: MarkdownView): Promise<void> {
    const file = view.file!;
    if (view.getMode() === 'source') {
      const m = view.editor.getLine(view.editor.getCursor().line).trim().match(CHARACTER_RE);
      if (m) return openCharacterSheet(this.app, file, m[1].trim());
    }
    const names = (await this.characters.playCast(file, view.editor.getValue())).names;
    new CharacterPickerModal(this.app, names, name => void openCharacterSheet(this.app, file, name)).open();
  }

  private async renumber(view: MarkdownView, root: TFolder | null): Promise<void> {
    try {
      const changed = root ? await renumberSplitScenes(this.app, root) : renumberInEditor(view.editor);
      new Notice(changed === 0 ? 'La numérotation est déjà à jour.'
        : root ? `${changed} scène(s) renumérotée(s).` : `${changed} titre(s) renuméroté(s).`);
    } catch (e) {
      new Notice((e as Error).message);
    }
  }

  private async openExport(file: TFile, format: ExportFormat): Promise<void> {
    try {
      const ctx = await prepareExport(this.app, file);
      const saveLayouts = (saved: SavedLayout[]) => { this.settings.savedLayouts = saved; void this.saveSettings(); };
      new ExportModal(this.app, ctx, format, this.settings.exportTypography, normalizeLayout(this.settings.exportLayout), this.settings.savedLayouts, saveLayouts, (absolutePath, options) => {
        this.settings.exportLayout = options.layout;
        void this.saveSettings();
        const write = format === 'pdf'
          ? writePdf(ctx, absolutePath, options)
          : writeOdt(this.app, ctx, absolutePath, this.settings.authorName, options);
        write.catch(err => {
          console.error(`[Théâtre Writer] Erreur export ${format.toUpperCase()}:`, err);
          new Notice(`Export ${format.toUpperCase()} impossible : ${(err as Error).message}`);
        });
      }).open();
    } catch (err) {
      console.error('[Théâtre Writer] Erreur préparation export:', err);
    }
  }

  private async openPlayView(type: string, file: TFile): Promise<void> {
    const leaf = this.app.workspace.getLeaf('tab');
    await leaf.setViewState({ type, active: true, state: { file: file.path } });
  }

  // ---- Markdown post-processor -----------------------------------------

  processMarkdown(el: HTMLElement, sourcePath: string): void {
    const colors = this.settings.characterColors;
    const source = this.app.vault.getAbstractFileByPath(sourcePath);

    el.querySelectorAll<HTMLParagraphElement>('p').forEach(p => {
      // Plusieurs répliques sans ligne vide entre elles forment un seul paragraphe :
      // chaque nom en gras en début de ligne (après un <br>) est une étiquette de réplique.
      let atLineStart = true;
      let replique    = false;
      for (const node of Array.from(p.childNodes)) {
        if (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()) continue;
        if (node.nodeName === 'BR') { atLineStart = true; continue; }
        if (atLineStart && node.nodeName === 'STRONG') {
          const m = (node.textContent ?? '').trim().match(NAME_LABEL_RE);
          if (m) {
            const strong = node as HTMLElement;
            strong.addClass('theatre-character-name');
            if (source instanceof TFile) {
              const name = m[1].trim();
              strong.setAttr('title', 'Ctrl/⌘+clic : fiche du personnage');
              strong.addEventListener('click', e => {
                if (e.ctrlKey || e.metaKey) void openCharacterSheet(this.app, source, name);
              });
            }
            if (colors) {
              strong.addClass('theatre-colored');
              strong.style.setProperty('--theatre-hue', String(hueFor(m[1])));
            }
            replique = true;
          }
        }
        atLineStart = false;
      }
      if (replique) p.addClass('theatre-character-line');

      // Didascalie : <p> dont le seul enfant non-vide est <em>
      const nonEmpty = Array.from(p.childNodes).filter(
        n => !(n.nodeType === Node.TEXT_NODE && !n.textContent?.trim())
      );
      if (nonEmpty.length === 1 && nonEmpty[0].nodeName === 'EM') {
        p.addClass('theatre-stage-direction');
      }
    });
  }

  // ---- Stats view -------------------------------------------------------

  private async refreshStatsViews(): Promise<void> {
    for (const leaf of this.app.workspace.getLeavesOfType(STATS_VIEW_TYPE)) {
      if (leaf.view instanceof TheatreStatsView) await leaf.view.refresh();
    }
  }

  async activateStatsView(): Promise<void> {
    const leaves = this.app.workspace.getLeavesOfType(STATS_VIEW_TYPE);
    if (leaves.length) {
      this.app.workspace.revealLeaf(leaves[0]);
      if (leaves[0].view instanceof TheatreStatsView) await leaves[0].view.refresh();
      return;
    }
    const leaf = this.app.workspace.getRightLeaf(false);
    if (leaf) {
      await leaf.setViewState({ type: STATS_VIEW_TYPE, active: true });
      this.app.workspace.revealLeaf(leaf);
    }
  }

  // ---- Settings --------------------------------------------------------

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  refreshEditorExtensions(): void {
    this.editorExtensions.length = 0;
    this.editorExtensions.push(...buildEditorExtensions(this));
    this.app.workspace.updateOptions();
  }
}

// ---- Settings tab -------------------------------------------------------

class TheatreSettingTab extends PluginSettingTab {
  plugin: TheatreWriterPlugin;
  constructor(app: App, plugin: TheatreWriterPlugin) { super(app, plugin); this.plugin = plugin; }

  private toggle(
    name: string,
    desc: string,
    key: 'editorFormatting' | 'characterColors' | 'lint' | 'frenchQuotes' | 'exportTypography' | 'statusBar',
    after: () => void = () => this.plugin.refreshEditorExtensions(),
  ): void {
    new Setting(this.containerEl)
      .setName(name)
      .setDesc(desc)
      .addToggle(t => t
        .setValue(this.plugin.settings[key])
        .onChange(async v => {
          this.plugin.settings[key] = v;
          await this.plugin.saveSettings();
          after();
        }));
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName('Écriture').setHeading();
    this.toggle('Mise en forme dans l’éditeur',
      'Noms des personnages, didascalies et vers mis en forme pendant la frappe (Aperçu en direct et mode Source).',
      'editorFormatting');
    this.toggle('Une couleur par personnage',
      'Chaque nom de personnage garde la même couleur, dans l’éditeur comme en lecture.',
      'characterColors');
    this.toggle('Vérifications',
      'Souligne les noms proches d’un autre (faute de frappe probable), absents de la distribution, '
      + 'et les répliques mal formées.',
      'lint');
    this.toggle('Guillemets français à la frappe',
      'Dans une pièce, " devient « ou » selon le contexte, avec les espaces insécables.',
      'frenchQuotes');

    new Setting(containerEl).setName('Personnages').setHeading();
    new Setting(containerEl)
      .setName('Détection automatique des personnages')
      .setDesc('Propose à la saisie les personnages trouvés dans toutes les scènes de la pièce.')
      .addToggle(t => t
        .setValue(this.plugin.settings.autoDetectCharacters)
        .onChange(async v => { this.plugin.settings.autoDetectCharacters = v; await this.plugin.saveSettings(); }));

    new Setting(containerEl)
      .setName('Personnages fixes')
      .setDesc('Proposés dans toutes les pièces (un par ligne). Pour une seule pièce, déclarez plutôt '
        + 'personnages: dans son en-tête (index.md ou fichier de la pièce).')
      .addTextArea(t => {
        t.setPlaceholder('HAMLET\nOPHÉLIE\nGERTRUDE')
          .setValue(this.plugin.settings.characters.join('\n'))
          .onChange(async v => {
            this.plugin.settings.characters = v.split('\n').map(s => s.trim().toUpperCase()).filter(Boolean);
            await this.plugin.saveSettings();
          });
        t.inputEl.rows  = 8;
        t.inputEl.style.width = '100%';
      });

    new Setting(containerEl).setName('Statistiques').setHeading();
    this.toggle('Barre d’état',
      'Affiche la scène en cours, son nombre de répliques et sa durée estimée ; la pièce entière au survol.',
      'statusBar', () => this.plugin.statusBar?.request());

    new Setting(containerEl)
      .setName('Débit de parole')
      .setDesc('Mots prononcés par minute, pour estimer la durée des scènes et de la pièce.')
      .addText(t => t
        .setPlaceholder('130')
        .setValue(String(this.plugin.settings.wordsPerMinute))
        .onChange(async v => {
          const n = parseInt(v, 10);
          if (!Number.isFinite(n) || n <= 0) return;
          this.plugin.settings.wordsPerMinute = n;
          await this.plugin.saveSettings();
          this.plugin.statusBar?.request();
        }));

    new Setting(containerEl)
      .setName('Objectif quotidien')
      .setDesc('Mots à écrire par jour dans vos pièces (0 : pas d’objectif). Progression dans la barre d’état '
        + 'et historique dans le panneau des statistiques.')
      .addText(t => t
        .setPlaceholder('0')
        .setValue(String(this.plugin.settings.dailyWordGoal))
        .onChange(async v => {
          const n = parseInt(v, 10);
          if (!Number.isFinite(n) || n < 0) return;
          this.plugin.settings.dailyWordGoal = n;
          await this.plugin.saveSettings();
          this.plugin.statusBar?.request();
        }));

    new Setting(containerEl).setName('Export ODT et PDF').setHeading();
    new Setting(containerEl)
      .setName('Auteur')
      .setDesc('Nom affiché dans les métadonnées ODT.')
      .addText(t => t
        .setPlaceholder('Votre nom')
        .setValue(this.plugin.settings.authorName)
        .onChange(async v => { this.plugin.settings.authorName = v; await this.plugin.saveSettings(); }));

    this.toggle('Typographie française par défaut',
      'Coche par défaut l’option de l’export : « », espaces insécables avant ; : ! ?, points de suspension, apostrophes courbes.',
      'exportTypography', () => undefined);
  }
}
