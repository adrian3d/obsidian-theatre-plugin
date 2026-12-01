import { ItemView, TFile, WorkspaceLeaf, type ViewStateResult } from 'obsidian';
import { createApp, type App as VueApp } from 'vue';
import { diffLines, toBlocks, type DiffBlock } from './diff';
import { currentPlayText, formatVersionDate, versionText } from './versions';
import VersionDiff from './components/VersionDiff.vue';

export const VERSION_VIEW_TYPE = 'theatre-version-view';

export interface VersionDiffData {
  message?: string;
  label: string;
  date: string;
  added: number;
  removed: number;
  blocks: DiffBlock[];
}

interface VersionState { file?: string; version?: string }

export class VersionDiffView extends ItemView {
  private filePath    = '';
  private versionPath = '';
  private label       = '';
  private vueApp: VueApp | null = null;

  constructor(leaf: WorkspaceLeaf) {
    super(leaf);
  }

  getViewType()    { return VERSION_VIEW_TYPE; }
  getDisplayText() { return this.label ? `Comparaison — ${this.label}` : 'Comparaison de versions'; }
  getIcon()        { return 'git-compare'; }

  getState(): Record<string, unknown> {
    return { file: this.filePath, version: this.versionPath };
  }

  async setState(state: VersionState, result: ViewStateResult): Promise<void> {
    this.filePath    = state?.file ?? '';
    this.versionPath = state?.version ?? '';
    await super.setState(state, result);
    this.vueApp?.unmount();
    this.contentEl.empty();
    this.vueApp = createApp(VersionDiff, {
      load:          () => this.loadDiff(),
      onOpenVersion: () => void this.openVersion(),
    });
    this.vueApp.mount(this.contentEl);
  }

  async onClose(): Promise<void> {
    this.vueApp?.unmount();
    this.vueApp = null;
    this.contentEl.empty();
  }

  private async loadDiff(): Promise<VersionDiffData> {
    const file    = this.app.vault.getAbstractFileByPath(this.filePath);
    const version = this.app.vault.getAbstractFileByPath(this.versionPath);
    if (!(file instanceof TFile) || !(version instanceof TFile)) {
      return { message: 'Pièce ou version introuvable.', label: '', date: '', added: 0, removed: 0, blocks: [] };
    }
    const fm = this.app.metadataCache.getFileCache(version)?.frontmatter;
    this.label = typeof fm?.version === 'string' ? fm.version : version.basename;

    const before = (await versionText(this.app, version)).split('\n');
    const after  = (await currentPlayText(this.app, file)).text.split('\n');
    const lines  = diffLines(before, after);
    return {
      label:   this.label,
      date:    typeof fm?.date === 'string' ? formatVersionDate(fm.date) : '',
      added:   lines.filter(l => l.type === 'add').length,
      removed: lines.filter(l => l.type === 'del').length,
      blocks:  toBlocks(lines),
    };
  }

  private async openVersion(): Promise<void> {
    const version = this.app.vault.getAbstractFileByPath(this.versionPath);
    if (version instanceof TFile) await this.app.workspace.getLeaf('tab').openFile(version);
  }
}
