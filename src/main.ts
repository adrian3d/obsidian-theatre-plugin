import { Plugin, debounce } from 'obsidian';
import type { Extension } from '@codemirror/state';

import { CharacterHues } from './character-hues';
import { CharacterIndex } from './characters';
import { buildEditorExtensions } from './editor';
import { invalidateEditorContextCache } from './editor/context';
import { carnetFeature } from './features/carnet-feature';
import { castFeature } from './features/cast-feature';
import { castingFeature } from './features/casting-feature';
import { characterSheetFeature } from './features/character-sheet-feature';
import { coherenceFeature } from './features/coherence-feature';
import { exportFeature } from './features/export-feature';
import type { Feature } from './features/feature';
import { helpFeature } from './features/help-feature';
import { navigationFeature } from './features/navigation-feature';
import { notesFeature } from './features/notes-feature';
import { relationFeature } from './features/relation-feature';
import { replyFeature } from './features/reply-feature';
import { structureFeature } from './features/structure-feature';
import { structureNavFeature } from './features/structure-nav-feature';
import { versionFeature } from './features/version-feature';
import { viewFeature } from './features/view-feature';
import type { TheatreHost } from './host';
import { TheatreSettingTab } from './settings-tab';
import { Signal } from './signal';
import { TheatreStatusBar } from './status-bar';
import { DEFAULT_SETTINGS, type TheatreSettings } from './types';
import { WritingTracker, pruneLog } from './writing-log';

const FEATURES: Feature[] = [
  structureFeature,
  replyFeature,
  characterSheetFeature,
  castFeature,
  relationFeature,
  coherenceFeature,
  navigationFeature,
  notesFeature,
  carnetFeature,
  viewFeature,
  castingFeature,
  versionFeature,
  exportFeature,
  helpFeature,
  structureNavFeature,
];

/** Le compteur de mots écrits se sauvegarde au calme, pas à chaque frappe. */
const WRITING_SAVE_DELAY = 5000;

export default class TheatreWriterPlugin extends Plugin implements TheatreHost {
  settings: TheatreSettings = { ...DEFAULT_SETTINGS };
  characters!: CharacterIndex;
  hues!: CharacterHues;
  writing!: WritingTracker;
  statusBar: TheatreStatusBar | null = null;
  readonly editorActivity = new Signal();
  private editorExtensions: Extension[] = [];

  async onload(): Promise<void> {
    await this.loadSettings();
    this.characters = new CharacterIndex(this.app, () => this.settings);
    this.hues = new CharacterHues(this.app);
    this.settings.writingLog = pruneLog(this.settings.writingLog);
    this.writing = new WritingTracker(() => this.settings.writingLog, debounce(() => void this.saveSettings(), WRITING_SAVE_DELAY, true));

    this.editorExtensions.push(...buildEditorExtensions(this));
    this.registerEditorExtension(this.editorExtensions);
    this.statusBar = new TheatreStatusBar(this, this.addStatusBarItem());
    this.register(this.editorActivity.on(() => this.statusBar?.request()));

    for (const feature of FEATURES) feature({ plugin: this, app: this.app, host: this });

    this.registerEvent(this.app.vault.on('delete', f => {
      this.characters.forget(f.path);
      invalidateEditorContextCache();
    }));
    this.registerEvent(this.app.vault.on('rename', (_f, oldPath) => {
      this.characters.forget(oldPath);
      invalidateEditorContextCache();
    }));
    this.registerEvent(this.app.vault.on('create', invalidateEditorContextCache));
    this.registerEvent(this.app.metadataCache.on('changed', file => {
      invalidateEditorContextCache();
      this.hues.fileChanged(file);
    }));
    // Obsidian annonce chaque fichier du coffre à l'ouverture : on n'écoute qu'une fois le coffre chargé.
    this.app.workspace.onLayoutReady(() => {
      const reset = debounce(() => this.hues.reset(), 500, true);
      this.registerEvent(this.app.vault.on('create', reset));
      this.registerEvent(this.app.vault.on('delete', reset));
      this.registerEvent(this.app.vault.on('rename', reset));
    });
    this.addSettingTab(new TheatreSettingTab(this.app, this, this));
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  /** Réglages de l'éditeur changés : le tableau d'extensions est rempli à nouveau, à la même place. */
  refreshEditorExtensions(): void {
    this.editorExtensions.length = 0;
    this.editorExtensions.push(...buildEditorExtensions(this));
    this.app.workspace.updateOptions();
  }
}
