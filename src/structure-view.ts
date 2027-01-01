import { MarkdownView, TFile, debounce, type WorkspaceLeaf } from 'obsidian';
import { shallowRef } from 'vue';
import { editorContent, resolvePlayFrom } from './assembler';
import type { TheatreHost } from './host';
import { structureFromContent, structureFromFiles, type StructureNode } from './structure';
import { VueView } from './ui/vue-view';
import { openAt } from './ui/open-at';
import { PlayReaderView, READER_VIEW_TYPE } from './reader-view';
import StructurePanel from './components/StructurePanel.vue';

export const STRUCTURE_VIEW_TYPE = 'theatre-structure-view';

/** Délai après la dernière modification avant de rafraîchir le panneau. */
const REFRESH_DELAY = 400;
/** Délai pour suivre le scroll dans la relecture. */
const SCROLL_DELAY = 150;

type StructureHost = Pick<TheatreHost, 'settings'>;

interface StructureData {
  nodes: StructureNode[];
  activeId: string | null;
  message: string | null;
  /** Fichier de la pièce courante. */
  playFile: TFile | null;
}

/**
 * Panneau latéral « Structure de la pièce » : arborescence des actes et scènes,
 * avec suivi de la scène active (éditeur ou relecture) et navigation clavier.
 */
export class StructureView extends VueView {
  private data = shallowRef<StructureData>({ nodes: [], activeId: null, message: null, playFile: null });
  private refreshSoon = debounce(() => { void this.refresh(); }, REFRESH_DELAY, true);
  private scrollSoon = debounce(() => { void this.followReaderScroll(); }, SCROLL_DELAY, true);

  constructor(leaf: WorkspaceLeaf, private host: StructureHost) {
    super(leaf);
  }

  getViewType()    { return STRUCTURE_VIEW_TYPE; }
  getDisplayText() { return 'Structure de la pièce'; }
  getIcon()        { return 'list-tree'; }

  async onOpen(): Promise<void> {
    this.show(StructurePanel, () => ({
      nodes:    this.data.value.nodes,
      activeId: this.data.value.activeId,
      message:  this.data.value.message,
      onOpenScene: (node: StructureNode) => void this.openScene(node),
    }));
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.refreshSoon()));
    this.registerEvent(this.app.workspace.on('editor-change', () => this.refreshSoon()));
    this.registerEvent(this.app.vault.on('modify', () => this.refreshSoon()));
    this.registerEvent(this.app.vault.on('create', () => this.refreshSoon()));
    this.registerEvent(this.app.vault.on('delete', () => this.refreshSoon()));
    this.registerEvent(this.app.vault.on('rename', () => this.refreshSoon()));
    // Suivre le scroll dans la relecture.
    this.registerEvent(this.app.workspace.on('active-leaf-change', (leaf) => {
      if (leaf?.view instanceof PlayReaderView) this.attachReaderScroll(leaf);
    }));
    await this.refresh();
    // Donner le focus au panneau après le montage du composant Vue.
    setTimeout(() => {
      this.contentEl.querySelector<HTMLElement>('.theatre-structure')?.focus();
    }, 100);
    // Si une relecture est ouverte, attacher le scroll.
    const readerLeaf = this.app.workspace.getLeavesOfType(READER_VIEW_TYPE)
      .find(l => l.view instanceof PlayReaderView);
    if (readerLeaf) this.attachReaderScroll(readerLeaf);
  }

  async onClose(): Promise<void> {
    this.refreshSoon.cancel();
    this.scrollSoon.cancel();
    await super.onClose();
  }

  /** Trouve la vue de relecture ouverte, peu importe quel leaf a le focus. */
  private getReaderView(): PlayReaderView | null {
    const leaves = this.app.workspace.getLeavesOfType(READER_VIEW_TYPE);
    for (const leaf of leaves) {
      if (leaf.view instanceof PlayReaderView) return leaf.view;
    }
    return null;
  }

  /** Rafraîchit la structure à partir du fichier actif. */
  async refresh(): Promise<void> {
    // Si une relecture est ouverte, utiliser son fichier.
    const readerView = this.getReaderView();
    if (readerView) {
      const file = readerView.playFile();
      if (file) {
        await this.refreshForFile(file, null);
        this.followReaderScroll();
        return;
      }
    }

    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const file = view?.file ?? this.app.workspace.getActiveFile();
    if (!file || file.extension !== 'md') {
      this.data.value = { nodes: [], activeId: null, message: 'Ouvrez une pièce de théâtre.', playFile: null };
      return;
    }
    await this.refreshForFile(file, view?.editor.getCursor().line ?? 0);
  }

  /** Rafraîchit la structure pour un fichier donné. */
  private async refreshForFile(file: TFile, cursorLine: number | null): Promise<void> {
    const play = resolvePlayFrom(this.app, file);
    if (!play.root && play.files.length === 1 && play.files[0].path === file.path) {
      // Pièce en un seul fichier : parser le contenu.
      const content = editorContent(this.app, file) ?? await this.app.vault.cachedRead(file);
      const nodes = structureFromContent(content, file.path);
      const activeId = cursorLine !== null ? this.findActiveId(nodes, cursorLine) : this.findActiveIdInFiles(nodes, file.path);
      this.data.value = {
        nodes,
        activeId,
        message: nodes.length === 0 ? 'Aucune scène trouvée.' : null,
        playFile: file,
      };
      return;
    }

    // Pièce découpée : construire depuis les fichiers.
    const files: { file: TFile; actName: string | null }[] = [];
    for (const f of play.files) {
      const actName = play.root && f.parent && f.parent !== play.root && !f.parent.isRoot()
        ? f.parent.name
        : null;
      files.push({ file: f, actName });
    }
    const nodes = structureFromFiles(files);
    const activeId = this.findActiveIdInFiles(nodes, file.path);
    this.data.value = {
      nodes,
      activeId,
      message: nodes.length === 0 ? 'Aucune scène trouvée.' : null,
      playFile: play.castFile ?? play.files[0] ?? file,
    };
  }

  /** Trouve l'id du nœud actif (dernière scène au-dessus du curseur). */
  private findActiveId(nodes: StructureNode[], cursorLine: number): string | null {
    const flat: StructureNode[] = [];
    const collect = (list: StructureNode[]) => {
      for (const node of list) {
        flat.push(node);
        if (node.isAct) collect(node.children);
      }
    };
    collect(nodes);
    let activeId: string | null = null;
    for (const node of flat) {
      if (node.line !== null && node.line <= cursorLine) activeId = node.id;
    }
    return activeId;
  }

  /** Trouve l'id du nœud correspondant au fichier actif. */
  private findActiveIdInFiles(nodes: StructureNode[], filePath: string): string | null {
    for (const node of nodes) {
      if (!node.isAct && node.filePath === filePath) return node.id;
      if (node.isAct) {
        for (const child of node.children) {
          if (child.filePath === filePath) return child.id;
        }
      }
    }
    return null;
  }

  /** Attache un listener de scroll à la vue de relecture. */
  private attachReaderScroll(leaf: WorkspaceLeaf): void {
    const view = leaf.view;
    if (!(view instanceof PlayReaderView)) return;
    const handler = () => this.scrollSoon();
    // Écouter le scroll sur le contentEl et ses ancêtres jusqu'au workspace.
    let el: HTMLElement | null = view.contentEl;
    const listeners: { el: HTMLElement; handler: () => void }[] = [];
    while (el && el !== document.body) {
      el.addEventListener('scroll', handler, { passive: true });
      listeners.push({ el, handler });
      el = el.parentElement;
    }
    this.register(() => {
      for (const { el, handler } of listeners) {
        el.removeEventListener('scroll', handler);
      }
    });
  }

  /** Suit la scène visible dans la relecture au scroll. */
  private async followReaderScroll(): Promise<void> {
    const readerView = this.getReaderView();
    if (!readerView) return;
    const file = readerView.playFile();
    if (!file) return;

    // Trouver la scène visible en haut du viewport.
    // On prend le premier bloc dont le haut est >= -50 (presque visible)
    // et <= 200 (zone de repère en haut de l'écran).
    const sceneBlocks = readerView.contentEl.querySelectorAll<HTMLElement>('.theatre-reader-scene');
    let activePath: string | null = null;
    for (const block of sceneBlocks) {
      const rect = block.getBoundingClientRect();
      // Le bloc est "actif" s'il est visible en haut de l'écran :
      // son haut est entre -50 (légèrement au-dessus) et 200 (zone de repère).
      if (rect.top >= -50 && rect.top <= 200) {
        activePath = block.dataset.scenePath ?? null;
        break; // Premier bloc visible = scène active.
      }
      // Si le bloc est complètement au-dessus de l'écran, on continue.
      if (rect.top + rect.height < -50) continue;
      // Si le bloc est en dessous de la zone de repère, on s'arrête.
      if (rect.top > 200) break;
    }
    // Fallback : si aucun bloc dans la zone, prendre le dernier dont le haut <= 200.
    if (!activePath) {
      for (const block of sceneBlocks) {
        const rect = block.getBoundingClientRect();
        if (rect.top <= 200) {
          activePath = block.dataset.scenePath ?? null;
        } else {
          break;
        }
      }
    }
    if (activePath) {
      const nodes = this.data.value.nodes;
      const activeId = this.findActiveIdInFiles(nodes, activePath);
      if (activeId && activeId !== this.data.value.activeId) {
        this.data.value = { ...this.data.value, activeId };
      }
    }
  }

  /** Ouvre la scène correspondant au nœud. */
  async openScene(node: StructureNode): Promise<void> {
    if (node.isAct || !node.filePath) return;

    // Si une relecture est ouverte, scroller vers la scène au lieu d'ouvrir le fichier.
    const readerView = this.getReaderView();
    if (readerView) {
      const sceneBlock = readerView.contentEl.querySelector<HTMLElement>(
        `.theatre-reader-scene[data-scene-path="${node.filePath}"]`
      );
      if (sceneBlock) {
        sceneBlock.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }

    // Sinon, ouvrir le fichier dans l'éditeur.
    const file = this.app.vault.getAbstractFileByPath(node.filePath);
    if (!(file instanceof TFile)) return;
    await openAt(this.app, file, node.line);
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    view?.editor.focus();
  }

  /** Donne le focus au panneau pour la navigation clavier. */
  focusPanel(): void {
    this.contentEl.querySelector<HTMLElement>('.theatre-structure')?.focus();
  }
}
