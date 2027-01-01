import { MarkdownView, TFile, debounce, type WorkspaceLeaf } from 'obsidian';
import { shallowRef } from 'vue';
import { characterCard, speakerAtLine, type CharacterCard } from './character-card';
import { loadPanelContext, type PanelContext } from './character-panel-query';
import { openCharacterSheet } from './character-sheets';
import type { TheatreHost } from './host';
import { LiveQuery } from './ui/live-query';
import { openAt } from './ui/open-at';
import { VueView } from './ui/vue-view';
import CharacterPanel from './components/CharacterPanel.vue';

export const CHARACTER_PANEL_VIEW_TYPE = 'theatre-character-panel';

/** La pièce se relit au calme ; le curseur, lui, est suivi aussitôt. */
const REFRESH_DELAY = 800;

interface Focus {
  file: TFile;
  /** Ligne de la réplique sous le curseur, ou du curseur. */
  line: number;
  name: string | null;
}

type PanelHost = Pick<TheatreHost, 'settings' | 'editorActivity'>;

/** Panneau latéral : le personnage de la réplique sous le curseur, ce qu'il est, ses rapports à ce moment, ce qu'il a dit. */
export class CharacterPanelView extends VueView {
  private focus = shallowRef<Focus | null>(null);
  private query: LiveQuery<PanelContext>;
  private requestedContext: string | null = null;
  private refreshSoon = debounce(() => { if (this.focus.value) void this.query.refresh(); }, REFRESH_DELAY, true);

  constructor(leaf: WorkspaceLeaf, private host: PanelHost) {
    super(leaf);
    this.query = new LiveQuery(() => loadPanelContext(this.app, this.focus.value!.file, this.host.settings.characterColors));
  }

  getViewType()    { return CHARACTER_PANEL_VIEW_TYPE; }
  getDisplayText() { return 'Panneau du personnage'; }
  getIcon()        { return 'user'; }

  async onOpen(): Promise<void> {
    this.show(CharacterPanel, () => ({
      card:            this.card(),
      message:         this.message(),
      onOpenSheet:     (name: string) => this.focus.value && void openCharacterSheet(this.app, this.focus.value.file, name),
      onOpenCharacter: (name: string) => this.focus.value && void openCharacterSheet(this.app, this.focus.value.file, name),
      onOpenStep:      (path: string, line: number | null) => void this.goTo(path, line),
      onOpenReply:     (order: number, line: number) => void this.goTo(this.query.data.value?.files[order] ?? '', line),
    }));
    this.register(this.host.editorActivity.on(() => this.follow()));
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.follow()));
    this.registerEvent(this.app.workspace.on('editor-change', () => this.refreshSoon()));
    this.registerEvent(this.app.vault.on('modify', f => { if (this.concerns(f.path)) this.refreshSoon(); }));
    this.follow();
  }

  async onClose(): Promise<void> {
    this.refreshSoon.cancel();
    this.query.stop();
    await super.onClose();
  }

  /**
   * Suit le curseur de l'éditeur actif. Hors d'une réplique (didascalie avant la première, panneau cliqué),
   * le personnage précédent reste affiché.
   */
  follow(): void {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view?.file) return;
    const cursorLine = view.editor.getCursor().line;
    const speaker = speakerAtLine(i => view.editor.getLine(i), cursorLine);
    const previous = this.focus.value;
    if (!speaker && previous?.file.path === view.file.path) return;

    const next: Focus = speaker
      ? { file: view.file, line: speaker.line, name: speaker.name }
      : { file: view.file, line: cursorLine, name: null };
    if (previous?.file.path === next.file.path && previous.line === next.line && previous.name === next.name) return;

    this.focus.value = next;
    this.ensureContext(view.file);
  }

  /** Une seule demande par fichier ; LiveQuery regroupe les demandes qui se chevauchent. */
  private ensureContext(file: TFile): void {
    if (this.query.data.value?.files.includes(file.path) || this.requestedContext === file.path) return;
    this.requestedContext = file.path;
    void this.query.refresh().then(
      () => undefined,
      error => {
        if (this.requestedContext === file.path) this.requestedContext = null;
        console.error('[Théâtre Writer] Panneau du personnage :', error);
      },
    );
  }

  private card(): CharacterCard | null {
    const focus   = this.focus.value;
    const context = this.query.data.value;
    if (!focus?.name || !context) return null;
    const order = context.files.indexOf(focus.file.path);
    return order < 0 ? null : characterCard(context, focus.name, { order, line: focus.line });
  }

  /** Pourquoi aucun personnage n'est affiché. */
  private message(): string | null {
    const focus   = this.focus.value;
    const context = this.query.data.value;
    const outside = context && (!context.files.includes(focus?.file.path ?? '') || (!context.replies.length && !context.cast.length));
    if (!focus || outside) return 'Ouvrez une scène de la pièce.';
    return focus.name ? null : 'Placez le curseur dans une réplique.';
  }

  private concerns(path: string): boolean {
    const context = this.query.data.value;
    if (!context) return false;
    return context.files.includes(path) || path.startsWith(context.sheetFolder) || (!!context.scope && path.startsWith(context.scope));
  }

  private async goTo(path: string, line: number | null): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) await openAt(this.app, file, line);
  }
}
