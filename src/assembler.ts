/**
 * Reconstruction d'une pièce de théâtre distribuée en dossiers/fichiers.
 *
 * Principe central : l'assemblage se fait toujours par SCAN des dossiers,
 * jamais en suivant les liens de l'index.md.
 *
 * → Ajouter une nouvelle scène = créer le fichier dans le bon dossier.
 *   Aucune mise à jour manuelle de l'index n'est nécessaire.
 *
 * L'index.md (créé par splitter.ts) sert uniquement à :
 *   - Conserver le titre exact de la pièce
 *   - Naviguer dans Obsidian via les liens wiki
 *
 * Structures supportées :
 *
 *   PlayTitle/          ← dossier racine (avec ou sans index.md)
 *     Scène 1.md
 *     Scène 2.md
 *
 *   PlayTitle/
 *     Acte I/
 *       Scène 1.md
 *     Acte II/
 *       Scène 1.md
 *
 *   PlayTitle/          ← créé par splitter.ts
 *     index.md          ← titre + liens wiki (ignoré pour l'assemblage)
 *     Acte I - Titre/
 *       index.md
 *       Scène 1.md
 *     Acte II - Titre/
 *       Scène 1.md
 */

import { App, TFile, TFolder, normalizePath } from 'obsidian';
import { splitFrontmatter } from './parser';

// ---- Helpers ------------------------------------------------------------

/** Fichiers .md du dossier (hors index.md), triés alphanumériquement. */
function sortedMdFiles(folder: TFolder): TFile[] {
  return [...folder.children]
    .filter((c): c is TFile =>
      c instanceof TFile && c.extension === 'md' && c.name !== 'index.md'
    )
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
}

/** Sous-dossiers, triés alphanumériquement. */
function sortedSubfolders(folder: TFolder): TFolder[] {
  return [...folder.children]
    .filter((c): c is TFolder => c instanceof TFolder)
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
}

/** Vrai si le dossier possède un index.md. */
function hasIndex(app: App, folder: TFolder): boolean {
  return (
    app.vault.getAbstractFileByPath(normalizePath(`${folder.path}/index.md`)) instanceof TFile
  );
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
  return mdCount >= 2 || (mdCount >= 1 && folderCount >= 1) || folderCount >= 1;
}

/** Lit le titre `# ...` de l'index.md du dossier, si disponible. */
async function titleFromIndex(app: App, folder: TFolder): Promise<string | null> {
  const indexFile = app.vault.getAbstractFileByPath(
    normalizePath(`${folder.path}/index.md`)
  );
  if (!(indexFile instanceof TFile)) return null;
  const content = await app.vault.read(indexFile);
  const m       = content.match(/^#\s+(.+)/m);
  return m?.[1] ?? null;
}

// ---- Détection de la racine de la pièce ---------------------------------

/**
 * Remonte l'arborescence depuis `file` pour trouver le dossier racine.
 * Cherche jusqu'à 2 niveaux au-dessus.
 */
export function findPlayRoot(app: App, file: TFile): TFolder | null {
  const parent      = file.parent;
  const grandparent = file.parent?.parent;

  // Dossier avec index.md (structure splitter) — priorité
  if (grandparent instanceof TFolder && hasIndex(app, grandparent)) return grandparent;
  if (parent      instanceof TFolder && hasIndex(app, parent))      return parent;

  // Dossier sans index.md mais structure de pièce
  if (parent      instanceof TFolder && looksLikePlayFolder(parent))      return parent;
  if (grandparent instanceof TFolder && looksLikePlayFolder(grandparent)) return grandparent;

  return null;
}

// ---- Assemblage par scan ------------------------------------------------

/**
 * Assemble la pièce complète par scan physique des dossiers.
 * Toute nouvelle scène ajoutée dans le bon dossier est automatiquement incluse.
 */
export async function assemblePlay(app: App, playRoot: TFolder): Promise<string> {
  // Titre : index.md si présent, sinon nom du dossier
  const title = (await titleFromIndex(app, playRoot)) ?? playRoot.name;

  let result = `# ${title}\n\n`;

  const directScenes  = sortedMdFiles(playRoot);
  const actSubfolders = sortedSubfolders(playRoot);

  if (actSubfolders.length > 0) {
    // Structure avec sous-dossiers = actes
    for (const actFolder of actSubfolders) {
      // Nom de l'acte : index.md de l'acte si présent, sinon nom du dossier
      const actTitle = (await titleFromActFolder(app, actFolder)) ?? actFolder.name;
      result += `## ${actTitle}\n\n`;

      for (const sceneFile of sortedMdFiles(actFolder)) {
        result += await sceneBlock(app, sceneFile);
      }
    }
    // Scènes directement à la racine (hors actes)
    for (const f of directScenes) {
      result += await sceneBlock(app, f);
    }
  } else {
    // Scènes directement dans le dossier racine
    for (const sceneFile of directScenes) {
      result += await sceneBlock(app, sceneFile);
    }
  }

  return result.trim();
}

/**
 * Extrait le titre d'un dossier d'acte depuis son index.md (`## ...`).
 */
async function titleFromActFolder(app: App, folder: TFolder): Promise<string | null> {
  const indexFile = app.vault.getAbstractFileByPath(
    normalizePath(`${folder.path}/index.md`)
  );
  if (!(indexFile instanceof TFile)) return null;
  const content = await app.vault.read(indexFile);
  const m       = content.match(/^##\s+(.+)/m);
  return m?.[1] ?? null;
}

/**
 * Retourne le contenu d'une scène sans son frontmatter, précédé de `### NomFichier`
 * si le fichier ne commence pas déjà par un titre Markdown.
 */
async function sceneBlock(app: App, file: TFile): Promise<string> {
  const raw     = splitFrontmatter(await app.vault.read(file)).body.trim();
  const hasHead = raw.trimStart().match(/^#{1,3}\s/);
  const header  = hasHead ? '' : `### ${file.basename}\n\n`;
  return header + raw + '\n\n';
}

// ---- API publique --------------------------------------------------------

export async function tryAssembleFullPlay(
  app: App,
  file: TFile,
): Promise<{ content: string; title: string; rootFolder: TFolder } | null> {
  const root = findPlayRoot(app, file);
  if (!root) return null;

  const content = await assemblePlay(app, root);
  if (!content.trim()) return null;

  const m     = content.match(/^#\s+(.+)/m);
  const title = m?.[1] ?? root.name;

  return { content, title, rootFolder: root };
}
