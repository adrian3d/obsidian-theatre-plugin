import { App, MarkdownView, TFile, TFolder, normalizePath, type TAbstractFile } from 'obsidian';
import { resolvePlay, sortedMdFiles, sortedSubfolders, resolvePlayFrom } from './assembler';
import { nameKey, parseCast } from './cast';
import { rebuildIndex, type IndexSection } from './index-content';
import { sceneNumberOf, setFirstSceneNumber, withSceneNumber } from './numbering';
import { renameRoleInCastings } from './casting-ops';
import { renameCharacterSheet, type SheetRename } from './character-sheets';
import { renameInCastValue, renameInContent } from './rename';
import type { TheatreSettings } from './types';

interface SceneMove {
  file: TFile;
  basename: string;
  number: number;
}

export interface RenameSummary {
  labels: number;
  mentions: number;
  markers: number;
  files: number;
  /** Ce qu'est devenue la fiche du personnage, s'il en avait une. */
  sheet: SheetRename;
}

/** Enregistre les éditeurs ouverts sur ces fichiers, pour ne pas perdre la frappe des dernières secondes. */
export async function saveOpenViews(app: App, files: TFile[]): Promise<void> {
  const paths = new Set(files.map(f => f.path));
  for (const leaf of app.workspace.getLeavesOfType('markdown')) {
    const view = leaf.view;
    if (view instanceof MarkdownView && view.file && paths.has(view.file.path)) await view.save();
  }
}

export async function syncPlayIndex(app: App, root: TFolder): Promise<void> {
  const index = app.vault.getAbstractFileByPath(normalizePath(`${root.path}/index.md`));
  if (!(index instanceof TFile)) return;

  const link = (f: TFile) => {
    const target = app.metadataCache.fileToLinktext(f, index.path, true);
    return target === f.basename ? `[[${target}]]` : `[[${target}|${f.basename}]]`;
  };
  const acts = sortedSubfolders(root);
  const sections: IndexSection[] = [
    ...acts.map(a => ({ heading: a.name, links: sortedMdFiles(a).map(link) })),
    { heading: null, links: sortedMdFiles(root).map(link) },
  ];

  const prefix   = root.isRoot() ? '' : `${root.path}/`;
  const actNames = new Set(acts.map(a => a.name));
  const isManaged = (linkpath: string) => {
    const dest = app.metadataCache.getFirstLinkpathDest(linkpath, index.path);
    if (dest) return dest.path.startsWith(prefix) && dest.name !== 'index.md';
    const parts = linkpath.split('/');
    return actNames.has(parts[0]) || sceneNumberOf(parts[parts.length - 1]) !== null;
  };

  const current = await app.vault.read(index);
  const next    = rebuildIndex(current, sections, isManaged);
  if (next.trimEnd() !== current.trimEnd()) await app.vault.modify(index, next);
}

const targetPath = (m: SceneMove) => normalizePath(`${m.file.parent!.path}/${m.basename}.md`);

/**
 * Sans la mise à jour automatique des liens, `fileManager.renameFile` ouvre une confirmation
 * par fichier : inutilisable sur un lot. On renomme alors sans toucher aux liens ; ceux de
 * l'index sont de toute façon régénérés par syncPlayIndex.
 */
export function renameEntry(app: App): (entry: TAbstractFile, path: string) => Promise<void> {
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
  const rename = renameEntry(app);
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
  const changed = await applySceneMoves(app, moves);
  if (changed > 0) await syncPlayIndex(app, root);
  return changed;
}

/** Renumérote les scènes du dossier en laissant libre le numéro qui suit `after` ; renvoie ce numéro. */
export async function makeRoomAfter(app: App, folder: TFolder, after: TFile): Promise<number> {
  const scenes   = numberedScenes(folder);
  const ordered  = sortedMdFiles(folder);
  const position = ordered.indexOf(after);
  // Rang selon l'ordre du dossier : `after` peut ne pas être numéroté (un fichier de notes rangé parmi les scènes).
  const gap      = scenes.filter(s => ordered.indexOf(s) <= position).length;
  await applySceneMoves(app, sequentialMoves(scenes, i => (i < gap ? i + 1 : i + 2)));
  return gap + 1;
}

export async function renameCharacterInPlay(
  app: App,
  settings: TheatreSettings,
  file: TFile,
  from: string,
  to: string,
  alsoInText: boolean,
): Promise<RenameSummary> {
  const play    = resolvePlayFrom(app, file);
  const targets = [...new Set([...play.files, ...(play.castFile ? [play.castFile] : [])])];
  await saveOpenViews(app, targets);

  const summary: RenameSummary = { labels: 0, mentions: 0, markers: 0, files: 0, sheet: null };
  for (const f of targets) {
    const preview = renameInContent(await app.vault.read(f), from, to, alsoInText);
    if (preview.labels + preview.mentions + preview.markers === 0) continue;
    await app.vault.process(f, c => renameInContent(c, from, to, alsoInText).content);
    summary.labels   += preview.labels;
    summary.mentions += preview.mentions;
    summary.markers  += preview.markers;
    summary.files++;
  }

  const castFile = play.castFile;
  const declared = castFile && app.metadataCache.getFileCache(castFile)?.frontmatter?.personnages;
  if (castFile && parseCast(declared).some(m => nameKey(m.name) === nameKey(from))) {
    await app.fileManager.processFrontMatter(castFile, fm => {
      fm.personnages = renameInCastValue(fm.personnages, from, to);
    });
  }

  if (settings.characters.some(c => nameKey(c) === nameKey(from))) {
    const renamed = settings.characters.map(c => (nameKey(c) === nameKey(from) ? to : c));
    settings.characters = [...new Set(renamed)];
  }
  await renameRoleInCastings(app, play, from, to);
  summary.sheet = await renameCharacterSheet(app, play, from, to);
  return summary;
}
