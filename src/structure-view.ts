import { MarkdownView, TFile, debounce, type WorkspaceLeaf } from 'obsidian';
import { shallowRef } from 'vue';
import { editorContent, resolvePlayFrom } from './assembler';
import type { TheatreHost } from './host';
import { structureFromContent, structureFromFiles, type StructureNode } from './structure';
import { VueView } from './ui/vue-view';
import { openAt } from './ui/open-at';
import StructurePanel from './components/StructurePanel.vue';

export const STRUCTURE_VIEW_TYPE = 'theatre-structure-view';

/** Délai après la dernière modification avant de rafraîchir le panneau. */
const REFRESH_DELAY = 400;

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
 * avec suivi de la scène active et navigation clavier.
 */
export class StructureView extends VueView {
  private data = shallowRef<StructureData>({ nodes: [], activeId: null, message: null, playFile: null });
  private refreshSoon = debounce(() => { void this.refresh(); }, REFRESH_DELAY, true);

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
    await this.refresh();
    // Donner le focus au panneau après le montage du composant Vue.
    setTimeout(() => {
      this.contentEl.querySelector<HTMLElement>('.theatre-structure')?.focus();
    }, 100);
  }

  async onClose(): Promise<void> {
    this.refreshSoon.cancel();
    await super.onClose();
  }

  /** Rafraîchit la structure à partir du fichier actif. */
  async refresh(): Promise<void> {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const file = view?.file ?? this.app.workspace.getActiveFile();
    if (!file || file.extension !== 'md') {
      this.data.value = { nodes: [], activeId: null, message: 'Ouvrez une pièce de théâtre.', playFile: null };
      return;
    }

    const play = resolvePlayFrom(this.app, file);
    if (!play.root && play.files.length === 1 && play.files[0].path === file.path) {
      // Pièce en un seul fichier : parser le contenu.
      const content = editorContent(this.app, file) ?? await this.app.vault.cachedRead(file);
      const nodes = structureFromContent(content, file.path);
      const activeId = this.findActiveId(nodes, view?.editor.getCursor().line ?? 0);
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
    // Aplatir dans l'ordre du document et garder la dernière scène avant le curseur.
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

  /** Ouvre la scène correspondant au nœud et rend le focus à l'éditeur. */
  async openScene(node: StructureNode): Promise<void> {
    if (node.isAct || !node.filePath) return;
    const file = this.app.vault.getAbstractFileByPath(node.filePath);
    if (!(file instanceof TFile)) return;
    await openAt(this.app, file, node.line);
    // Rendre le focus à l'éditeur.
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    view?.editor.focus();
  }

  /** Donne le focus au panneau pour la navigation clavier. */
  focusPanel(): void {
    this.contentEl.querySelector<HTMLElement>('.theatre-structure')?.focus();
  }
}
