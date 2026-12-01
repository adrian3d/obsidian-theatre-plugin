import { App, MarkdownView, TFile, TFolder, normalizePath } from 'obsidian';
import { sortedMdFiles, sortedSubfolders } from './assembler';
import { sceneNumberOf, setFirstSceneNumber, withSceneNumber } from './numbering';

interface SceneMove {
  file: TFile;
  basename: string;
  number: number;
}

/** Enregistre les éditeurs ouverts sur ces fichiers, pour ne pas perdre la frappe des dernières secondes. */
export async function saveOpenViews(app: App, files: TFile[]): Promise<void> {
  const paths = new Set(files.map(f => f.path));
  for (const leaf of app.workspace.getLeavesOfType('markdown')) {
    const view = leaf.view;
    if (view instanceof MarkdownView && view.file && paths.has(view.file.path)) await view.save();
  }
}

const targetPath = (m: SceneMove) => normalizePath(`${m.file.parent!.path}/${m.basename}.md`);

/**
 * Sans la mise à jour automatique des liens, `fileManager.renameFile` ouvre une confirmation
 * par fichier : inutilisable sur un lot. On renomme alors sans toucher aux liens.
 */
function renamer(app: App): (file: TFile, path: string) => Promise<void> {
  const vault = app.vault as unknown as { getConfig?: (key: string) => unknown };
  return vault.getConfig?.('alwaysUpdateLinks') === true
    ? (file, path) => app.fileManager.renameFile(file, path)
    : (file, path) => app.vault.rename(file, path);
}

/** Refuse tout le lot avant la moindre écriture si deux scènes visent le même nom ou un fichier existant. */
function assertNoCollision(app: App, renames: SceneMove[]): void {
  const moving  = new Set(renames.map(m => m.file.path));
  const targets = new Set<string>();
  for (const m of renames) {
    const target   = targetPath(m);
    const occupant = app.vault.getAbstractFileByPath(target);
    if (targets.has(target) || (occupant && !moving.has(occupant.path))) {
      throw new Error(`« ${m.basename} » existe déjà : renumérotation annulée, aucun fichier modifié.`);
    }
    targets.add(target);
  }
}

async function applySceneMoves(app: App, moves: SceneMove[]): Promise<number> {
  const renames = moves.filter(m => m.basename !== m.file.basename);
  assertNoCollision(app, renames);
  await saveOpenViews(app, moves.map(m => m.file));

  let changed = 0;
  for (const m of moves) {
    const content = await app.vault.read(m.file);
    if (setFirstSceneNumber(content, m.number) === content) continue;
    await app.vault.process(m.file, c => setFirstSceneNumber(c, m.number));
    if (m.basename === m.file.basename) changed++;
  }

  // Deux temps : un nom cible peut être encore occupé par une scène qui n'a pas été renommée.
  const rename = renamer(app);
  const stamp  = Date.now();
  for (const [i, m] of renames.entries()) {
    await rename(m.file, normalizePath(`${m.file.parent!.path}/~renumerotation-${stamp}-${i}.md`));
  }
  for (const m of renames) await rename(m.file, targetPath(m));
  return changed + renames.length;
}

export function numberedScenes(folder: TFolder): TFile[] {
  return sortedMdFiles(folder).filter(f => sceneNumberOf(f.basename) !== null);
}

/** Numérote selon la position (et non selon les numéros actuels, qui peuvent se répéter : 2, 2b). */
function sequentialMoves(scenes: TFile[], numberAt: (index: number) => number): SceneMove[] {
  return scenes.map((file, i) => {
    const number = numberAt(i);
    return { file, basename: withSceneNumber(file.basename, number)!, number };
  });
}

export async function renumberSplitScenes(app: App, root: TFolder): Promise<number> {
  const moves = [...sortedSubfolders(root), root].flatMap(folder => sequentialMoves(numberedScenes(folder), i => i + 1));
  return applySceneMoves(app, moves);
}

/** Renumérote les scènes du dossier en laissant libre le numéro qui suit `after` ; renvoie ce numéro. */
export async function makeRoomAfter(app: App, folder: TFolder, after: TFile): Promise<number> {
  const scenes = numberedScenes(folder);
  const gap    = scenes.indexOf(after) + 1;
  await applySceneMoves(app, sequentialMoves(scenes, i => (i < gap ? i + 1 : i + 2)));
  return gap + 1;
}
