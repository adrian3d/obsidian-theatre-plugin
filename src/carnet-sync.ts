import { TFile, normalizePath, type App } from 'obsidian';
import { resolvePlayFrom, sideFolderPath } from './assembler';
import { refreshCarnetHome, syncRelationsPage } from './carnet';
import { syncCastingPages } from './casting-ops';
import { castingPages } from './casting-query';
import { FAMILY_TREE_PAGE, syncFamilyTreePage } from './family-tree-page';
import { updateRelationCanvas } from './relation-canvas-file';

/** Pages du carnet que le plugin réécrit ; les modifier ne doit pas relancer leur propre mise à jour. */
const GENERATED = ['Carnet.md', 'Relations.md', 'Relations.canvas', FAMILY_TREE_PAGE];

function generatedPages(app: App, carnet: string): Set<string> {
  return new Set(GENERATED.filter(name => app.vault.getAbstractFileByPath(normalizePath(`${carnet}/${name}`)) instanceof TFile));
}

/** Le dossier du carnet de la pièce de `file`, s'il a des pages à tenir à jour et que `file` n'en est pas une. */
export function carnetToRefresh(app: App, file: TFile): string | null {
  if (file.extension !== 'md') return null;
  const carnet = sideFolderPath(resolvePlayFrom(app, file), 'Carnet');
  if (GENERATED.some(name => file.path === normalizePath(`${carnet}/${name}`))) return null;
  return generatedPages(app, carnet).size > 0 || castingPages(app, resolvePlayFrom(app, file)).length > 0 ? carnet : null;
}

/**
 * Remet à jour les pages générées du carnet après un changement dans la pièce (fiche, lien, repère de rapport) :
 * seulement celles que l'auteur a déjà créées, sans les ouvrir. `force` crée aussi la page d'accueil qui manque.
 * Renvoie les pages réécrites.
 */
export async function refreshCarnetPages(app: App, from: TFile, force = false): Promise<string[]> {
  const play  = resolvePlayFrom(app, from);
  const pages = generatedPages(app, sideFolderPath(play, 'Carnet'));
  if (force) pages.add('Carnet.md');
  if (pages.has('Carnet.md'))        await refreshCarnetHome(app, play);
  if (pages.has('Relations.md'))     await syncRelationsPage(app, from);
  if (pages.has('Relations.canvas')) await updateRelationCanvas(app, from);
  if (pages.has(FAMILY_TREE_PAGE))   await syncFamilyTreePage(app, from);
  const castings = await syncCastingPages(app, from);
  return [...GENERATED.filter(name => pages.has(name)), ...castings.map(page => page.name)];
}
