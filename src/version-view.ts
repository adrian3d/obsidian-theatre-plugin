import { TFile, type ViewStateResult } from 'obsidian';
import { LiveQuery } from './ui/live-query';
import { VueView } from './ui/vue-view';
import { loadVersionDiff, type VersionDiffData } from './version-query';
import VersionDiff from './components/VersionDiff.vue';
import { openAt } from './ui/open-at';

export const VERSION_VIEW_TYPE = 'theatre-version-view';

interface VersionState { file?: string; version?: string }

export class VersionDiffView extends VueView {
  private filePath    = '';
  private versionPath = '';
  private query = new LiveQuery<VersionDiffData>(() => loadVersionDiff(this.app, this.filePath, this.versionPath));

  getViewType()    { return VERSION_VIEW_TYPE; }
  getDisplayText() {
    const label = this.query.data.value?.label;
    return label ? `Comparaison — ${label}` : 'Comparaison de versions';
  }
  getIcon()        { return 'git-compare'; }

  getState(): Record<string, unknown> {
    return { file: this.filePath, version: this.versionPath };
  }

  async setState(state: VersionState, result: ViewStateResult): Promise<void> {
    this.filePath    = state?.file ?? '';
    this.versionPath = state?.version ?? '';
    await super.setState(state, result);
    this.show(VersionDiff, () => ({
      data:          this.query.data.value,
      onRefresh:     () => void this.query.refresh(),
      onOpenVersion: () => void this.openVersion(),
    }));
    await this.query.refresh();
  }

  async onClose(): Promise<void> {
    this.query.stop();
    await super.onClose();
  }

  private async openVersion(): Promise<void> {
    const version = this.app.vault.getAbstractFileByPath(this.versionPath);
    if (version instanceof TFile) await openAt(this.app, version);
  }
}
