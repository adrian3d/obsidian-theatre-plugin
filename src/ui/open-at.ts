import { TFile, type App, type WorkspaceLeaf } from 'obsidian';
import { resolvePlayFrom } from '../assembler';

function leafShowing(app: App, file: TFile): WorkspaceLeaf | null {
  let found: WorkspaceLeaf | null = null;
  app.workspace.iterateAllLeaves(leaf => {
    if (!found && (leaf.view as { file?: TFile | null }).file?.path === file.path) found = leaf;
  });
  return found;
}

/** Ouvre le fichier, dans son onglet s'il est déjà ouvert, sinon dans un nouvel onglet ; à la ligne donnée s'il y en a une. */
export async function openAt(app: App, file: TFile, line: number | null = null): Promise<void> {
  const leaf = leafShowing(app, file) ?? app.workspace.getLeaf('tab');
  await leaf.openFile(file, { active: true, eState: line === null ? undefined : { line } });
}

function playKey(app: App, path: unknown): string | null {
  const file = typeof path === 'string' ? app.vault.getAbstractFileByPath(path) : null;
  if (!(file instanceof TFile)) return null;
  const play = resolvePlayFrom(app, file);
  return play.root?.path ?? play.castFile?.path ?? file.path;
}

/** Une vue de la pièce reprend l'onglet qui la montre déjà pour la même pièce, sinon s'ouvre dans un nouvel onglet. */
export async function openPlayView(app: App, type: string, file: TFile, state: Record<string, unknown> = {}): Promise<void> {
  const key  = playKey(app, file.path);
  const open = app.workspace.getLeavesOfType(type).find(leaf => playKey(app, leaf.view.getState().file) === key);
  const leaf = open ?? app.workspace.getLeaf('tab');
  await leaf.setViewState({ type, active: true, state: { ...state, file: file.path } });
  app.workspace.revealLeaf(leaf);
}
