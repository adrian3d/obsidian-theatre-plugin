import { MarkdownView, type App, type TFile } from 'obsidian';

/** Ouvre le fichier, dans son onglet s'il est déjà ouvert, sinon dans un nouvel onglet ; à la ligne donnée s'il y en a une. */
export async function openAt(app: App, file: TFile, line: number | null): Promise<void> {
  const opened = app.workspace.getLeavesOfType('markdown')
    .find(l => l.view instanceof MarkdownView && l.view.file?.path === file.path);
  const leaf = opened ?? app.workspace.getLeaf('tab');
  await leaf.openFile(file, { active: true, eState: line === null ? undefined : { line } });
}
