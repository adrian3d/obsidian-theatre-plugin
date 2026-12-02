import { MarkdownView, TFile, type WorkspaceLeaf } from 'obsidian';
import type { TheatreHost } from './host';
import { loadPresence, type PlayScene, type PresenceData } from './presence-query';
import { LiveQuery } from './ui/live-query';
import { PlayFileView } from './ui/play-file-view';
import PresenceTable from './components/PresenceTable.vue';

export const PRESENCE_VIEW_TYPE = 'theatre-presence-view';

type PresenceHost = Pick<TheatreHost, 'settings'>;

const MISSING: PresenceData = { title: '', message: 'Fichier introuvable.', scenes: [], acts: [], rows: [], maxWords: 0 };

export class PresenceView extends PlayFileView {
  private title = '';
  private scenes: PlayScene[] = [];
  private query = new LiveQuery(() => this.loadPresence());

  constructor(leaf: WorkspaceLeaf, private host: PresenceHost) {
    super(leaf);
  }

  getViewType()    { return PRESENCE_VIEW_TYPE; }
  getDisplayText() { return this.title ? `Présence — ${this.title}` : 'Tableau de présence'; }
  getIcon()        { return 'table'; }

  protected async openPlay(): Promise<void> {
    this.show(PresenceTable, () => ({
      data:        this.query.data.value,
      onRefresh:   () => void this.query.refresh(),
      onOpenScene: (index: number) => void this.openScene(index),
    }));
    await this.query.refresh();
  }

  protected playChanged(): Promise<void> {
    return this.query.refresh();
  }

  async onClose(): Promise<void> {
    this.query.stop();
    await super.onClose();
  }

  private async loadPresence(): Promise<PresenceData> {
    const file = this.app.vault.getAbstractFileByPath(this.filePath);
    if (!(file instanceof TFile)) return MISSING;
    const result = await loadPresence(this.app, file, this.host.settings.characterColors);
    this.title  = result.data.title;
    this.playScope  = result.scope;
    this.scenes = result.scenes;
    return result.data;
  }

  private async openScene(index: number): Promise<void> {
    const scene = this.scenes[index];
    if (!scene) return;
    const opened = this.app.workspace.getLeavesOfType('markdown')
      .find(l => l.view instanceof MarkdownView && l.view.file?.path === scene.file.path);
    const leaf = opened ?? this.app.workspace.getLeaf('tab');
    await leaf.openFile(scene.file, { active: true, eState: scene.line === null ? undefined : { line: scene.line } });
  }
}
