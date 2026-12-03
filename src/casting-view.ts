import { TFile, type ViewStateResult, type WorkspaceLeaf } from 'obsidian';
import type { TheatreHost } from './host';
import { loadCasting, isCastingPage, type CastingData } from './casting-query';
import { assignRole, copyCasting } from './casting-ops';
import type { PlayScene } from './presence-query';
import { LiveQuery } from './ui/live-query';
import { attempt } from './ui/notify';
import { openAt } from './ui/open-at';
import { PlayFileView } from './ui/play-file-view';
import RoleCasting from './components/RoleCasting.vue';

export const CASTING_VIEW_TYPE = 'theatre-casting-view';

type CastingHost = Pick<TheatreHost, 'settings'>;

/** « Répartition des rôles » : un comédien par rôle, ses conflits de présence et ses statistiques ; `page` : l'hypothèse affichée. */
export class CastingView extends PlayFileView {
  private title = '';
  private page: string | null = null;
  private scenes: PlayScene[] = [];
  private query = new LiveQuery(() => this.loadCasting());

  constructor(leaf: WorkspaceLeaf, private host: CastingHost) {
    super(leaf);
  }

  getViewType()    { return CASTING_VIEW_TYPE; }
  getDisplayText() { return this.title ? `Répartition — ${this.title}` : 'Répartition des rôles'; }
  getIcon()        { return 'users'; }

  getState(): Record<string, unknown> {
    return { ...super.getState(), page: this.page };
  }

  async setState(state: { file?: string; page?: string | null }, result: ViewStateResult): Promise<void> {
    this.page = state?.page ?? null;
    await super.setState(state, result);
  }

  async onOpen(): Promise<void> {
    await super.onOpen();
    // Dans une pièce en un seul fichier, le carnet est hors de la portée de la vue : la page de l'hypothèse est suivie à part.
    this.registerEvent(this.app.metadataCache.on('changed', f => {
      if (this.file() && isCastingPage(this.app, f)) void this.query.refresh();
    }));
  }

  protected async openPlay(): Promise<void> {
    this.show(RoleCasting, () => ({
      data:         this.query.data.value,
      onRefresh:    () => void this.query.refresh(),
      onAssign:     (role: string, actor: string) => this.assign(role, actor),
      onSelectPage: (path: string) => this.select(path),
      onCopyPage:   () => this.copy(),
      onOpenPage:   () => void this.openPage(),
      onOpenScene:  (index: number) => void this.openScene(index),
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

  private file(): TFile | null {
    const file = this.app.vault.getAbstractFileByPath(this.filePath);
    return file instanceof TFile ? file : null;
  }

  private async loadCasting(): Promise<CastingData | null> {
    const file = this.file();
    if (!file) return null;
    const result = await loadCasting(this.app, file, this.host.settings, this.page);
    this.title     = result.data.title;
    this.page      = result.data.page;
    this.playScope = result.scope;
    this.scenes    = result.scenes;
    return result.data;
  }

  private assign(role: string, actor: string): void {
    const file = this.file();
    if (!file) return;
    attempt('Attribution du rôle', async () => {
      this.page = (await assignRole(this.app, file, this.page, role, actor)).path;
    });
  }

  private select(path: string): void {
    this.page = path;
    void this.query.refresh();
  }

  private copy(): void {
    const file = this.file();
    if (!file) return;
    attempt('Nouvelle hypothèse', async () => {
      this.page = (await copyCasting(this.app, file, this.page)).path;
      await this.query.refresh();
    });
  }

  private async openPage(): Promise<void> {
    const page = this.page ? this.app.vault.getAbstractFileByPath(this.page) : null;
    if (page instanceof TFile) await openAt(this.app, page);
  }

  private async openScene(index: number): Promise<void> {
    const scene = this.scenes[index];
    if (scene) await openAt(this.app, scene.file, scene.line);
  }
}
