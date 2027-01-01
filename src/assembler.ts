/**
 * Reconstruction d'une pièce de théâtre distribuée en dossiers/fichiers.
 *
 * Principe central : l'assemblage se fait toujours par SCAN des dossiers,
 * jamais en suivant les liens de l'index.md.
 *
 * → Ajouter une nouvelle scène = créer le fichier dans le bon dossier.
 *   L'index.md est ensuite resynchronisé (play-ops.ts › syncPlayIndex) pour la navigation.
 *
 * Structures supportées :
 *
 *   PlayTitle/          ← dossier racine (avec ou sans index.md)
 *     Scène 1.md
 *     Scène 2.md
 *
 *   PlayTitle/          ← créé par splitter.ts
 *     index.md          ← titre, distribution (frontmatter), liens wiki
 *     Acte I - Titre/
 *       Scène 1.md
 *     Acte II - Titre/
 *       Scène 1.md
 */

import { App, MarkdownView, TFile, TFolder, normalizePath } from 'obsidian';
import { frontmatterLineCount, splitFrontmatter } from './parser';

export interface PlayInfo {
  /** Dossier racine d'une pièce découpée ; null pour une pièce en un seul fichier. */
  root: TFolder | null;
  /** Vrai si la racine a été trouvée grâce à son index.md (et non par heuristique). */
  indexed: boolean;
  /** Fichier portant la distribution (`personnages:`) : index.md de la racine, ou le fichier lui-même. */
  castFile: TFile | null;
  files: TFile[];
}

// Au-delà, un dossier « qui ressemble à une pièce » est plus probablement un dossier de notes.
const MAX_HEURISTIC_FILES = 300;

export type SideFolderKind = 'Personnages' | 'Versions' | 'Carnet';
const SIDE_FOLDER_KINDS: SideFolderKind[] = ['Personnages', 'Versions', 'Carnet'];

function sideFolderKind(name: string): SideFolderKind | undefined {
  return SIDE_FOLDER_KINDS.find(kind => name === kind || name.endsWith(` - ${kind}`));
}

/** Dossiers annexes (fiches, versions, carnet) : rangés avec la pièce, mais jamais lus comme des actes. */
function isSideFolder(name: string): boolean {
  return sideFolderKind(name) !== undefined;
}

/** Préfixe des chemins d'une pièce découpée (« Pièce/ ») ; '' pour un fichier seul. Sert à savoir si un fichier modifié en fait partie. */
export function playScope(play: PlayInfo): string {
  return play.root && !play.root.isRoot() ? `${play.root.path}/` : '';
}

export function safeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|#\[\]]/g, '-').trim();
}

/** `Pièce/Personnages` pour une pièce découpée, `Pièce - Personnages` à côté d'un fichier unique. */
export function sideFolderPath(play: PlayInfo, kind: SideFolderKind): string {
  if (play.root) return normalizePath(`${play.root.path}/${kind}`);
  const file = play.files[0];
  const dir  = file.parent && !file.parent.isRoot() ? `${file.parent.path}/` : '';
  return normalizePath(`${dir}${file.basename} - ${kind}`);
}

/**
 * Texte d'un éditeur ouvert sur ce fichier : il précède de quelques secondes la sauvegarde.
 * Seuls les onglets en édition comptent (l'actif d'abord) : un onglet en mode lecture peut
 * garder un texte périmé.
 */
function sourceViews(app: App): MarkdownView[] {
  return app.workspace.getLeavesOfType('markdown')
    .map(leaf => leaf.view)
    .filter((v): v is MarkdownView => v instanceof MarkdownView && v.getMode() === 'source' && !!v.file);
}

export function openEditorContents(app: App, paths?: ReadonlySet<string>): Map<string, string> {
  const active = app.workspace.getActiveViewOfType(MarkdownView);
  const byPath = new Map<string, MarkdownView>();
  for (const view of sourceViews(app)) {
    const path = view.file!.path;
    if (paths && !paths.has(path)) continue;
    const current = byPath.get(path);
    if (!current || view === active) byPath.set(path, view);
  }
  return new Map([...byPath].map(([path, view]) => [path, view.editor.getValue()]));
}

export function editorContent(app: App, file: TFile): string | null {
  const active = app.workspace.getActiveViewOfType(MarkdownView);
  const editing = sourceViews(app).filter(v => v.file?.path === file.path);
  const view = editing.find(v => v === active) ?? editing[0];
  return view ? view.editor.getValue() : null;
}

export async function ensureFolder(app: App, path: string): Promise<void> {
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof TFolder) return;
  if (existing) throw new Error(`${path} existe déjà en tant que fichier.`);
  await app.vault.createFolder(path);
}

export function sortedMdFiles(folder: TFolder): TFile[] {
  return [...folder.children]
    .filter((c): c is TFile =>
      c instanceof TFile && c.extension === 'md' && c.name !== 'index.md'
    )
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
}

export function sortedSubfolders(folder: TFolder): TFolder[] {
  return [...folder.children]
    .filter((c): c is TFolder => c instanceof TFolder && !isSideFolder(c.name))
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
}

/** Les fichiers à la racine de la pièce découpée sont les scènes d'avant le premier acte : le prologue. */
export function playSceneFiles(root: TFolder): TFile[] {
  return [...sortedMdFiles(root), ...sortedSubfolders(root).flatMap(sortedMdFiles)];
}

/**
 * `export: false` dans le frontmatter : le fichier est rangé avec les scènes (scène coupée, notes d'acte)
 * mais n'appartient pas à la pièce. Ni export, ni statistiques, ni relecture ; l'index garde son lien.
 */
export function isOutOfPlay(app: App, file: TFile): boolean {
  return app.metadataCache.getFileCache(file)?.frontmatter?.export === false;
}

function inPlay(app: App, files: TFile[]): TFile[] {
  return files.filter(f => !isOutOfPlay(app, f));
}

function indexFile(app: App, folder: TFolder): TFile | null {
  const f = app.vault.getAbstractFileByPath(normalizePath(`${folder.path}/index.md`));
  return f instanceof TFile ? f : null;
}

function hasTitleHeading(app: App, file: TFile): boolean {
  return app.metadataCache.getFileCache(file)?.headings?.some(h => h.level === 1) ?? false;
}

/** Un index.md d'acte ne porte qu'un `##` : seul l'index de la pièce a un titre `#` ou une distribution. */
function isPlayIndex(app: App, folder: TFolder | null | undefined): folder is TFolder {
  if (!folder) return false;
  const index = indexFile(app, folder);
  if (!index) return false;
  return hasTitleHeading(app, index)
    || app.metadataCache.getFileCache(index)?.frontmatter?.personnages !== undefined;
}

/**
 * Vrai si le dossier ressemble à un dossier "pièce" :
 * plusieurs .md, ou un mélange de .md et sous-dossiers.
 * Exclut la racine du vault pour éviter les faux positifs.
 */
function looksLikePlayFolder(folder: TFolder): boolean {
  if (folder.isRoot()) return false;
  const mdCount     = folder.children.filter(
    c => c instanceof TFile && (c as TFile).extension === 'md' && c.name !== 'index.md'
  ).length;
  const folderCount = folder.children.filter(c => c instanceof TFolder).length;
  return mdCount >= 2 || folderCount >= 1;
}

/**
 * Situe un fichier dans sa pièce. Un fichier qui porte son propre titre `#` est une pièce
 * en un seul fichier, même s'il partage son dossier avec d'autres pièces.
 */
export function resolvePlay(app: App, file: TFile): PlayInfo {
  const standalone: PlayInfo = { root: null, indexed: false, castFile: file, files: [file] };
  if (file.name !== 'index.md' && hasTitleHeading(app, file)) return standalone;

  const parent      = file.parent;
  const grandparent = parent?.parent;
  const indexed     = isPlayIndex(app, parent) ? parent : isPlayIndex(app, grandparent) ? grandparent : null;
  if (indexed) {
    return { root: indexed, indexed: true, castFile: indexFile(app, indexed), files: inPlay(app, playSceneFiles(indexed)) };
  }

  for (const candidate of [parent, grandparent]) {
    if (!(candidate instanceof TFolder) || !looksLikePlayFolder(candidate)) continue;
    const all = playSceneFiles(candidate);
    if (all.length > MAX_HEURISTIC_FILES) break;
    const files = inPlay(app, all);
    return { root: candidate, indexed: false, castFile: indexFile(app, candidate), files };
  }
  return standalone;
}

/**
 * La pièce d'un fichier, même rangé dans un dossier annexe (fiche du carnet, fiche de personnage) :
 * `Pièce/Carnet/Lieux/Le quai.md` appartient à `Pièce`, `Phèdre - Carnet/…` à `Phèdre.md`.
 */
export function resolvePlayFrom(app: App, file: TFile): PlayInfo {
  return sidePlay(app, file) ?? resolvePlay(app, file);
}

/**
 * Le fichier à lire pour la pièce de `file` : lui-même, sauf depuis un dossier annexe (fiche, carnet, version),
 * d'où l'on revient au fichier de la pièce. Une fiche a son propre titre `#` : lue telle quelle, elle passerait
 * pour une pièce en un seul fichier, sans scène.
 */
export function playEntryFile(app: App, file: TFile): TFile {
  const side = sidePlay(app, file);
  return side ? side.files[0] ?? side.castFile ?? file : file;
}

/** La pièce d'un fichier rangé dans un de ses dossiers annexes ; null pour un fichier rangé ailleurs. */
export function sidePlay(app: App, file: TFile): PlayInfo | null {
  for (let folder = file.parent; folder && !folder.isRoot(); folder = folder.parent) {
    const kind = sideFolderKind(folder.name);
    if (!kind || !folder.parent) continue;
    const playFile = folder.name === kind ? playEntry(app, folder.parent) : besideFile(app, folder, kind);
    if (playFile) return resolvePlay(app, playFile);
  }
  return null;
}

function playEntry(app: App, root: TFolder): TFile | null {
  return indexFile(app, root) ?? playSceneFiles(root)[0] ?? null;
}

function besideFile(app: App, folder: TFolder, kind: SideFolderKind): TFile | null {
  const dir  = folder.parent && !folder.parent.isRoot() ? `${folder.parent.path}/` : '';
  const file = app.vault.getAbstractFileByPath(normalizePath(`${dir}${folder.name.slice(0, -` - ${kind}`.length)}.md`));
  return file instanceof TFile ? file : null;
}

export async function playTitle(app: App, root: TFolder): Promise<string> {
  const index = indexFile(app, root);
  if (!index) return root.name;
  const m = (await app.vault.cachedRead(index)).match(/^#\s+(.+)/m);
  return m?.[1].trim() ?? root.name;
}

/**
 * Assemble la pièce complète par scan physique des dossiers.
 * Toute nouvelle scène ajoutée dans le bon dossier est automatiquement incluse.
 */
export async function assemblePlay(app: App, playRoot: TFolder): Promise<string> {
  let result = `# ${await playTitle(app, playRoot)}\n\n`;
  for (const f of inPlay(app, sortedMdFiles(playRoot))) result += await sceneBlock(app, f);

  for (const actFolder of sortedSubfolders(playRoot)) {
    const scenes = inPlay(app, sortedMdFiles(actFolder));
    if (scenes.length === 0) {
      result += await actWithoutScenes(app, actFolder);
      continue;
    }
    result += `## ${(await titleFromActFolder(app, actFolder)) ?? actFolder.name}\n\n`;
    for (const sceneFile of scenes) result += await sceneBlock(app, sceneFile);
  }

  return result.trim();
}

/** Acte sans scènes (un épilogue réduit à une didascalie, par exemple) : son texte est dans son index.md. */
async function actWithoutScenes(app: App, folder: TFolder): Promise<string> {
  const index = indexFile(app, folder);
  const text  = index ? splitFrontmatter(await app.vault.cachedRead(index)).body.trim() : '';
  return text.startsWith('## ') ? `${text}\n\n` : '';
}

/**
 * Extrait le titre d'un dossier d'acte depuis son index.md (`## ...`).
 */
async function titleFromActFolder(app: App, folder: TFolder): Promise<string | null> {
  const index = indexFile(app, folder);
  if (!index) return null;
  const m = (await app.vault.cachedRead(index)).match(/^##\s+(.+)/m);
  return m?.[1] ?? null;
}

export interface SceneBlock {
  markdown: string;
  /** Ligne du fichier source de chaque ligne du Markdown ; null pour l’en-tête généré et les fins de fichier. */
  lines: (number | null)[];
}

/**
 * Contenu d'une scène sans son frontmatter, précédé de `### NomFichier`
 * si le fichier ne commence pas déjà par un titre Markdown. La carte des lignes
 * permet à la relecture de relier chaque ligne rendue à sa ligne dans le fichier.
 */
export async function sceneBlockWithMap(app: App, file: TFile, content?: string): Promise<SceneBlock> {
  const source = content ?? await app.vault.cachedRead(file);
  const body    = splitFrontmatter(source).body;
  const raw     = body.trim();
  const hasHead = /^#{1,3}\s/.test(raw);
  const header  = hasHead ? '' : `### ${file.basename}\n\n`;
  const bodyLines = body.split('\n');
  const first = bodyLines.findIndex(line => line.trim() !== '');
  const firstFileLine = frontmatterLineCount(source.split('\n')) + Math.max(first, 0);
  const headerLines: (number | null)[] = header ? [null, null] : [];
  const coreLines: (number | null)[] = raw
    ? Array.from({ length: raw.split('\n').length }, (_, i) => firstFileLine + i)
    : [null];
  const lines = [...headerLines, ...coreLines, null, null];
  return { markdown: header + raw + '\n\n', lines };
}

export async function sceneBlock(app: App, file: TFile): Promise<string> {
  return (await sceneBlockWithMap(app, file)).markdown;
}
