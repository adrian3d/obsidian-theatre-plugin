import {
  App, Editor, MarkdownView, Menu, Plugin, PluginSettingTab, Setting, TFolder,
} from 'obsidian';
import { keymap } from '@codemirror/view';
import { Prec } from '@codemirror/state';

import { TheatreSettings, DEFAULT_SETTINGS } from './types';
import { extractCharacters } from './parser';
import { TheatreStatsView, STATS_VIEW_TYPE } from './stats-view';
import { CharacterSuggest } from './character-suggest';
import { InsertCharacterModal, ExportOdtModal, NewPlayModal, NewSceneModal, ShortcutsModal } from './modals';
import { splitPlayIntoFiles } from './splitter';
import { prepareExport, writeOdt } from './odt-exporter';

// Regex de détection d'une ligne de réplique (même pattern que le parser)
const CHARACTER_LINE_RE = /^\*\*[^*:]+?\s*:\*\*\s*/;

export default class TheatreWriterPlugin extends Plugin {
  settings: TheatreSettings = { ...DEFAULT_SETTINGS };
  private characterCache = new Map<string, string[]>();

  // ---- Lifecycle -------------------------------------------------------

  async onload() {
    await this.loadSettings();

    // Vue statistiques (panneau latéral)
    this.registerView(STATS_VIEW_TYPE, leaf => new TheatreStatsView(leaf, this));

    // Post-processeur Markdown (mode lecture + Live Preview)
    this.registerMarkdownPostProcessor(el => this.processMarkdown(el));

    // Autocomplétion des noms de personnages
    this.registerEditorSuggest(new CharacterSuggest(this.app, this));

    // Entrée en fin de réplique → nouvelle ligne déclenchant l'autocomplétion
    this.registerEditorExtension(
      Prec.high(keymap.of([{
        key: 'Enter',
        run: (view) => {
          const { state } = view;
          const sel = state.selection.main;
          if (!sel.empty) return false; // laisser le comportement par défaut si sélection

          const line = state.doc.lineAt(sel.head);
          if (!CHARACTER_LINE_RE.test(line.text)) return false; // pas une ligne de réplique
          if (sel.head !== line.to) return false;               // curseur pas en fin de ligne

          // Insère un saut de ligne + "**" pour déclencher l'autocomplétion
          view.dispatch({
            changes:   { from: sel.head, insert: '\n**' },
            selection: { anchor: sel.head + 3 },
          });
          return true;
        },
      }])),
    );

    // ---- Commandes -------------------------------------------------------

    this.addCommand({
      id: 'new-play',
      name: 'Nouvelle pièce…',
      callback: () => new NewPlayModal(this.app, this).open(),
    });

    this.addCommand({
      id: 'new-scene',
      name: 'Nouvelle scène…',
      checkCallback: (checking: boolean) => {
        const file   = this.app.workspace.getActiveFile();
        const folder = file?.parent;
        // Disponible si le fichier actif est dans un dossier non-racine
        if (!folder || folder.isRoot()) return false;
        if (!checking) new NewSceneModal(this.app, this, folder).open();
        return true;
      },
    });

    this.addCommand({
      id: 'insert-character-line',
      name: 'Insérer une réplique',
      hotkeys: [{ modifiers: ['Ctrl', 'Shift'], key: 'r' }],
      editorCallback: (editor: Editor, view: MarkdownView) => {
        new InsertCharacterModal(this.app, this, editor, view.file ?? null).open();
      },
    });

    this.addCommand({
      id: 'insert-stage-direction',
      name: 'Insérer une didascalie',
      hotkeys: [{ modifiers: ['Ctrl', 'Shift'], key: 'd' }],
      editorCallback: (editor: Editor) => {
        const sel = editor.getSelection();
        if (sel) {
          editor.replaceSelection(`*${sel}*`);
        } else {
          const { line, ch } = editor.getCursor();
          editor.replaceSelection('**');
          editor.setCursor({ line, ch: ch + 1 });
        }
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

    this.addCommand({
      id: 'export-odt',
      name: 'Exporter en ODT…',
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== 'md') return false;
        if (!checking) {
          prepareExport(this.app, file).then(ctx => {
            new ExportOdtModal(this.app, ctx, (absolutePath, options) => {
              writeOdt(this.app, ctx, absolutePath, this.settings.authorName, options).catch(err => {
                console.error('[Théâtre Writer] Erreur export ODT:', err);
              });
            }).open();
          }).catch(err => {
            console.error('[Théâtre Writer] Erreur préparation export:', err);
          });
        }
        return true;
      },
    });

    this.addCommand({
      id: 'show-shortcuts',
      name: 'Afficher les raccourcis',
      callback: () => new ShortcutsModal(this.app).open(),
    });

    // ---- Icône dans la barre latérale ------------------------------------
    this.addRibbonIcon('scroll-text', 'Théâtre Writer', () => this.activateStatsView());

    // ---- Menu contextuel de l'explorateur de fichiers -------------------
    this.registerEvent(
      this.app.workspace.on('file-menu', (menu: Menu, file) => {
        if (!(file instanceof TFolder)) return;

        // "Nouvelle pièce…" — sur tout dossier
        menu.addItem(item =>
          item
            .setTitle('Nouvelle pièce…')
            .setIcon('scroll-text')
            .onClick(() => new NewPlayModal(this.app, this, file).open())
        );

        // "Nouvelle scène…" — sur tout dossier non-racine
        if (!file.isRoot()) {
          menu.addItem(item =>
            item
              .setTitle('Nouvelle scène…')
              .setIcon('file-plus')
              .onClick(() => new NewSceneModal(this.app, this, file).open())
          );
        }
      }),
    );

    // Actualiser les stats lors d'un changement de fichier actif
    this.registerEvent(
      this.app.workspace.on('active-leaf-change', async () => {
        for (const leaf of this.app.workspace.getLeavesOfType(STATS_VIEW_TYPE)) {
          await (leaf.view as TheatreStatsView).refresh();
        }
      }),
    );

    this.addSettingTab(new TheatreSettingTab(this.app, this));
    console.log('Théâtre Writer chargé.');
  }

  onunload() {
    this.app.workspace.detachLeavesOfType(STATS_VIEW_TYPE);
  }

  // ---- Markdown post-processor -----------------------------------------

  processMarkdown(el: HTMLElement): void {
    el.querySelectorAll<HTMLParagraphElement>('p').forEach(p => {
      const first = p.firstElementChild;

      // Réplique : <p><strong>NOM :</strong> texte</p>
      if (first?.tagName === 'STRONG') {
        const txt = (first.textContent ?? '').trim();
        // Accepte : HAMLET :  /  Jean Valjean :  /  Marie-Antoinette :
        if (/^[A-ZÀ-Ÿa-zà-ÿ][\wÀ-ÿ\s\-'.]*\s*:$/.test(txt)) {
          p.addClass('theatre-character-line');
          first.addClass('theatre-character-name');
        }
      }

      // Didascalie : <p> dont le seul enfant non-vide est <em>
      const nonEmpty = Array.from(p.childNodes).filter(
        n => !(n.nodeType === Node.TEXT_NODE && !n.textContent?.trim())
      );
      if (nonEmpty.length === 1 && (nonEmpty[0] as Element).tagName === 'EM') {
        p.addClass('theatre-stage-direction');
      }
    });
  }

  // ---- Characters cache ------------------------------------------------

  getAllCharacters(file: import('obsidian').TFile | null): string[] {
    const chars = new Set<string>(this.settings.characters);
    if (file && this.settings.autoDetectCharacters) {
      (this.characterCache.get(file.path) ?? []).forEach(c => chars.add(c));
      // Refresh en arrière-plan
      this.app.vault.read(file).then(content => {
        this.characterCache.set(file.path, extractCharacters(content));
      });
    }
    return [...chars].sort();
  }

  // ---- Stats view -------------------------------------------------------

  async activateStatsView(): Promise<void> {
    const leaves = this.app.workspace.getLeavesOfType(STATS_VIEW_TYPE);
    if (leaves.length) {
      this.app.workspace.revealLeaf(leaves[0]);
      await (leaves[0].view as TheatreStatsView).refresh();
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
}

// ---- Settings tab -------------------------------------------------------

class TheatreSettingTab extends PluginSettingTab {
  plugin: TheatreWriterPlugin;
  constructor(app: App, plugin: TheatreWriterPlugin) { super(app, plugin); this.plugin = plugin; }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl('h2', { text: '🎭 Théâtre Writer — Paramètres' });

    new Setting(containerEl)
      .setName('Auteur')
      .setDesc('Nom affiché dans les métadonnées ODT.')
      .addText(t => t
        .setPlaceholder('Votre nom')
        .setValue(this.plugin.settings.authorName)
        .onChange(async v => { this.plugin.settings.authorName = v; await this.plugin.saveSettings(); }));

    new Setting(containerEl)
      .setName('Détection automatique des personnages')
      .setDesc('Ajoute automatiquement les personnages détectés dans le fichier actif à la liste de l\'autocomplétion.')
      .addToggle(t => t
        .setValue(this.plugin.settings.autoDetectCharacters)
        .onChange(async v => { this.plugin.settings.autoDetectCharacters = v; await this.plugin.saveSettings(); }));

    new Setting(containerEl)
      .setName('Personnages fixes')
      .setDesc('Personnages toujours disponibles dans l\'autocomplétion (un par ligne). Inutile si la détection automatique est activée.')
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
  }
}
