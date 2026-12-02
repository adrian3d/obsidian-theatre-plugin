import { MarkdownRenderChild, TFile, debounce, type App } from 'obsidian';
import { loadCharacterPresence, type CharacterPresence } from './character-presence';
import { openCharacterSheet } from './character-sheets';
import type { TheatreHost } from './host';
import { LiveQuery } from './ui/live-query';
import { openAt } from './ui/open-at';
import { mountVue, type VueHost } from './ui/vue-host';
import CharacterPresenceView from './components/CharacterPresence.vue';

export const CHARACTER_BLOCK = 'theatre-personnage';

/** Délai après la dernière modification d'une scène avant de recompter. */
const REFRESH_DELAY = 1000;

/**
 * Bloc « Dans la pièce » d'une fiche : calculé à chaque affichage et suivi en direct,
 * sans jamais réécrire la fiche. `source` : un autre nom de personnage, facultatif.
 */
export class CharacterBlock extends MarkdownRenderChild {
  private vueHost: VueHost | null = null;
  private query: LiveQuery<CharacterPresence>;
  private schedule = debounce(() => void this.query.refresh(), REFRESH_DELAY, true);

  constructor(el: HTMLElement, private app: App, private host: Pick<TheatreHost, 'settings'>, private sheet: TFile, source: string) {
    super(el);
    this.query = new LiveQuery(() => loadCharacterPresence(app, sheet, source, host.settings.wordsPerMinute));
  }

  onload(): void {
    this.vueHost = mountVue(this.containerEl, CharacterPresenceView, () => ({
      summary:         this.query.data.value?.summary ?? null,
      message:         this.query.data.value?.message ?? null,
      links:           this.query.data.value?.links ?? [],
      timeline:        this.query.data.value?.timeline ?? [],
      issues:          this.query.data.value?.issues ?? [],
      onOpenStep:      (path: string, line: number | null) => void this.openStep(path, line),
      onOpenScene:     (index: number) => void this.openScene(index),
      onOpenCharacter: (name: string) => void openCharacterSheet(this.app, this.sheet, name),
    }));
    this.registerEvent(this.app.vault.on('modify', f => { if (this.concerns(f.path)) this.schedule(); }));
    void this.query.refresh();
  }

  onunload(): void {
    this.schedule.cancel();
    this.query.stop();
    this.vueHost?.unmount();
  }

  /** Une scène de la pièce (ou le fichier d'une pièce en un seul fichier), ou la fiche elle-même. */
  private concerns(path: string): boolean {
    const presence = this.query.data.value;
    if (path === this.sheet.path || presence?.scenes.some(s => s.file.path === path)) return true;
    return !!presence?.scope && path.startsWith(presence.scope);
  }

  private async openStep(path: string, line: number | null): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) await openAt(this.app, file, line);
  }

  private async openScene(index: number): Promise<void> {
    const scene = this.query.data.value?.scenes[index];
    if (scene) await openAt(this.app, scene.file, scene.line);
  }
}
