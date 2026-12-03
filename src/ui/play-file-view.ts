import { TFile, debounce, type ViewStateResult } from 'obsidian';
import { VueView } from './vue-view';

/** Délai après la dernière modification d'un fichier de la pièce avant de rafraîchir la vue. */
const REFRESH_DELAY = 1000;

/**
 * Vue attachée à une pièce par le chemin d'un de ses fichiers (gardé dans l'état de l'onglet),
 * rafraîchie quand un fichier de la pièce change.
 */
export abstract class PlayFileView extends VueView {
  protected filePath = '';
  /** Préfixe des chemins de la pièce découpée, '' pour un fichier seul. */
  protected playScope = '';
  private scheduleRefresh = debounce(() => void this.playChanged(), REFRESH_DELAY, true);

  protected abstract openPlay(): Promise<void>;
  protected abstract playChanged(): Promise<void>;

  /** Le fichier d'où la vue a été ouverte : les commandes de la pièce restent proposées quand l'onglet a le focus. */
  playFile(): TFile | null {
    const file = this.app.vault.getAbstractFileByPath(this.filePath);
    return file instanceof TFile ? file : null;
  }

  getState(): Record<string, unknown> {
    return { file: this.filePath };
  }

  async setState(state: { file?: string }, result: ViewStateResult): Promise<void> {
    this.filePath = state?.file ?? '';
    await super.setState(state, result);
    await this.openPlay();
  }

  async onOpen(): Promise<void> {
    this.registerEvent(this.app.vault.on('modify', f => { if (this.concerns(f.path)) this.scheduleRefresh(); }));
  }

  async onClose(): Promise<void> {
    this.scheduleRefresh.cancel();
    await super.onClose();
  }

  private concerns(path: string): boolean {
    return path === this.filePath || (this.playScope !== '' && path.startsWith(this.playScope));
  }
}
