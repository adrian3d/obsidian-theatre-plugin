/**
 * Découpe une pièce de théâtre (un seul fichier Markdown)
 * en une arborescence dossiers/fichiers dans le coffre.
 *
 * Structure générée :
 *
 *   Titre de la pièce/
 *     index.md              ← UN seul index, à la racine de la pièce
 *     Acte I - Titre/
 *       Scène 1 - La chambre.md
 *       Scène 2 - Le couloir.md
 *     Acte II - Le dénouement/
 *       Scène 1 - La salle du trône.md
 *     Personnages/ Versions/ Carnet/   ← dossiers annexes de la pièce en un seul fichier, déplacés
 */

import { App, TFile, TFolder, normalizePath } from 'obsidian';
import type { SideFolderKind } from './assembler';
import { refreshCarnetPages } from './carnet-sync';
import { parseDocument, splitFrontmatter } from './parser';
import { renameEntry, syncPlayIndex } from './play-ops';
import type { Block } from './types';
import { plural } from './plural';

interface SceneSection { title: string; blocks: Block[] }
interface ActSection   { title: string; preamble: Block[]; scenes: SceneSection[] }

/** Ce que le découpage écrira, calculé sans rien toucher au coffre. */
export interface SplitPlan {
  source:  TFile;
  /** Dossier de la pièce, nommé d'après son titre `#`. */
  folder:  string;
  /** Sous-dossiers à créer (actes), après `folder`. */
  folders: string[];
  /** Fichiers à écrire, dans l'ordre ; `index.md` en dernier. */
  files:   { path: string; content: string }[];
  acts:    number;
  scenes:  number;
}

export interface SplitResult {
  index: TFile;
  /** Dossiers annexes rangés dans la pièce. */
  moved: SideFolderKind[];
  /** Dossiers annexes laissés en place : la pièce en a déjà un du même genre. */
  kept:  SideFolderKind[];
}

const SIDE_FOLDERS: SideFolderKind[] = ['Personnages', 'Versions', 'Carnet'];

function sanitize(name: string): string {
  return name.replace(/[\\/:*?"<>|#\[\]]/g, '-').trim();
}

function renderBlocks(blocks: Block[]): string {
  return blocks.map(b => b.raw).join('\n').trim();
}

async function ensureFolder(app: App, path: string): Promise<void> {
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof TFolder) return;
  if (existing) throw new Error(`${path} existe déjà en tant que fichier.`);
  await app.vault.createFolder(path);
}

async function writeFile(app: App, path: string, content: string): Promise<void> {
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof TFile) await app.vault.modify(existing, content);
  else                           await app.vault.create(path, content);
}

/** null si le document n'a ni acte ni scène. */
export async function planSplit(app: App, file: TFile): Promise<SplitPlan | null> {
  const { frontmatter, body } = splitFrontmatter(await app.vault.read(file));
  const blocks = parseDocument(body);
  if (!blocks.some(b => b.type === 'act' || b.type === 'scene')) return null;

  const titleBlock   = blocks.find(b => b.type === 'title');
  const playTitle    = sanitize(titleBlock?.text ?? file.basename);
  const displayTitle = titleBlock?.text ?? playTitle;

  const preamble: Block[] = [];
  const acts: ActSection[] = [];
  const rootScenes: SceneSection[] = [];
  let curAct:   ActSection   | null = null;
  let curScene: SceneSection | null = null;

  const flushScene = () => {
    if (!curScene) return;
    (curAct ? curAct.scenes : rootScenes).push(curScene);
    curScene = null;
  };
  const flushAct = () => {
    flushScene();
    if (curAct) { acts.push(curAct); curAct = null; }
  };

  for (const block of blocks) {
    if (block.type === 'title') { preamble.push(block); continue; }
    if (block.type === 'act')   { flushAct(); curAct = { title: sanitize(block.text), preamble: [], scenes: [] }; continue; }
    if (block.type === 'scene') { flushScene(); curScene = { title: sanitize(block.text), blocks: [block] }; continue; }
    if (curScene)    { curScene.blocks.push(block); }
    else if (curAct) { curAct.preamble.push(block); }
    else             { preamble.push(block); }
  }
  flushAct();

  const base   = file.parent && !file.parent.isRoot() ? `${file.parent.path}/` : '';
  const folder = normalizePath(`${base}${playTitle}`);
  const files: SplitPlan['files'] = [];

  // Le frontmatter de la pièce est reporté dans l'index ; syncPlayIndex y ajoute ensuite les liens des scènes.
  let indexMd = frontmatter ? `${frontmatter}\n\n# ${displayTitle}\n\n` : `# ${displayTitle}\n\n`;
  const preContent = renderBlocks(preamble.filter(b => b.type !== 'title'));
  if (preContent) indexMd += preContent + '\n\n';

  for (const act of acts) {
    const actFolder = normalizePath(`${folder}/${act.title}`);
    indexMd += `## ${act.title}\n\n`;
    const actPre = renderBlocks(act.preamble);
    if (actPre) indexMd += actPre + '\n\n';

    for (const scene of act.scenes) {
      files.push({ path: normalizePath(`${actFolder}/${scene.title}.md`), content: renderBlocks(scene.blocks) });
    }
    // Acte sans scènes : son texte reste dans son dossier, que l'assemblage lit à la place des scènes.
    if (!act.scenes.length) files.push({ path: normalizePath(`${actFolder}/index.md`), content: `## ${act.title}\n\n${actPre}`.trim() });
    indexMd += '\n';
  }

  // Scènes hors acte (pièce sans actes, ou scènes avant le premier acte) : à la racine.
  for (const scene of rootScenes) {
    files.push({ path: normalizePath(`${folder}/${scene.title}.md`), content: renderBlocks(scene.blocks) });
  }
  files.push({ path: normalizePath(`${folder}/index.md`), content: indexMd.trim() });

  return {
    source:  file,
    folder,
    folders: acts.map(a => normalizePath(`${folder}/${a.title}`)),
    files,
    acts:    acts.length,
    scenes:  rootScenes.length + acts.reduce((n, a) => n + a.scenes.length, 0),
  };
}

/** Fichiers déjà présents que le découpage remplacerait (pièce déjà découpée). */
export function splitConflicts(app: App, plan: SplitPlan): string[] {
  return plan.files.map(f => f.path).filter(path => app.vault.getAbstractFileByPath(path) instanceof TFile);
}

export async function applySplit(app: App, plan: SplitPlan): Promise<SplitResult> {
  await ensureFolder(app, plan.folder);
  for (const folder of plan.folders) await ensureFolder(app, folder);
  for (const { path, content } of plan.files) await writeFile(app, path, content);

  const root = app.vault.getAbstractFileByPath(plan.folder);
  if (root instanceof TFolder) await syncPlayIndex(app, root);
  const sides = await moveSideFolders(app, plan);

  const index = app.vault.getAbstractFileByPath(normalizePath(`${plan.folder}/index.md`));
  if (!(index instanceof TFile)) throw new Error(`${plan.folder}/index.md introuvable après le découpage.`);
  if (sides.moved.length) await refreshCarnetPages(app, index);
  return { index, ...sides };
}

/** Les fiches, versions et carnet de `Pièce.md` (`Pièce - Personnages/`…) suivent la pièce dans son dossier. */
async function moveSideFolders(app: App, plan: SplitPlan): Promise<{ moved: SideFolderKind[]; kept: SideFolderKind[] }> {
  const parent = plan.source.parent;
  const dir    = parent && !parent.isRoot() ? `${parent.path}/` : '';
  const rename = renameEntry(app);
  const moved: SideFolderKind[] = [];
  const kept:  SideFolderKind[] = [];

  for (const kind of SIDE_FOLDERS) {
    const from   = normalizePath(`${dir}${plan.source.basename} - ${kind}`);
    const folder = app.vault.getAbstractFileByPath(from);
    if (!(folder instanceof TFolder)) continue;
    const to = normalizePath(`${plan.folder}/${kind}`);
    if (app.vault.getAbstractFileByPath(to)) { kept.push(kind); continue; }
    await rename(folder, to);
    moved.push(kind);
  }
  if (moved.includes('Personnages')) {
    await retargetBases(app, normalizePath(`${plan.folder}/Carnet`),
      normalizePath(`${dir}${plan.source.basename} - Personnages`), normalizePath(`${plan.folder}/Personnages`));
  }
  return { moved, kept };
}

/** Le tableau des fiches (Bases) filtre sur le chemin du dossier Personnages : il suit le déplacement. */
async function retargetBases(app: App, carnet: string, from: string, to: string): Promise<void> {
  const folder = app.vault.getAbstractFileByPath(carnet);
  if (!(folder instanceof TFolder)) return;
  for (const child of folder.children) {
    if (!(child instanceof TFile) || child.extension !== 'base') continue;
    await app.vault.process(child, text => text.split(`file.inFolder(${JSON.stringify(from)})`).join(`file.inFolder(${JSON.stringify(to)})`));
  }
}

export function splitSummary(plan: SplitPlan, result: SplitResult): string {
  const folder = plan.folder.split('/').pop();
  let text = `Pièce découpée dans « ${folder}/ » (${plural(plan.acts, 'acte')}, ${plural(plan.scenes, 'scène')})`;
  if (result.moved.length) text += ` ; rangés dans la pièce : ${result.moved.join(', ')}`;
  for (const kind of result.kept) {
    text += ` ; « ${plan.source.basename} - ${kind} » laissé en place, « ${folder}/${kind} » existe déjà`;
  }
  return `${text}.`;
}
