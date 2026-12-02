import { MarkdownView, type App, type Plugin, type TFile } from 'obsidian';
import { resolvePlay, sidePlay } from '../assembler';
import { CHARACTER_RE } from '../parser';
import type { TheatreHost } from '../host';

/** Ce dont une fonctionnalité a besoin pour s'enregistrer : le plugin d'Obsidian et les services du plugin. */
export interface FeatureContext {
  readonly plugin: Plugin;
  readonly app:    App;
  readonly host:   TheatreHost;
}

/** Une fonctionnalité déclare ses commandes, menus, vues et événements ; ajouter une fonctionnalité ne touche pas aux autres. */
export type Feature = (ctx: FeatureContext) => void;

function activeMarkdownFile(app: App): TFile | null {
  const file = app.workspace.getActiveFile();
  return file && file.extension === 'md' ? file : null;
}

/**
 * Fichier actif d'une pièce (scène, index, fiche, page du carnet), condition des commandes de la pièce :
 * elles ne sont pas proposées dans une note qui n'a rien d'une pièce. Mêmes critères que les documents de théâtre
 * de l'éditeur : `personnages:`, index de pièce, ou au moins deux répliques.
 */
export function activePlayFile(app: App): TFile | null {
  const file = activeMarkdownFile(app);
  if (!file) return null;
  const play = sidePlay(app, file) ?? resolvePlay(app, file);
  if (play.indexed || play.castFile && app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages) return file;
  const view = app.workspace.getActiveViewOfType(MarkdownView);
  const text = view?.file === file ? view.getViewData() : '';
  return text.split('\n').filter(line => CHARACTER_RE.test(line.trim())).length >= 2 ? file : null;
}

/** Plugin du cœur d'Obsidian (Bases, Canvas…) actif : ils sont désactivables, les commandes qui s'en servent s'effacent sinon. */
export function corePluginEnabled(app: App, id: string): boolean {
  const internal = (app as unknown as { internalPlugins?: { getEnabledPluginById?: (id: string) => unknown } }).internalPlugins;
  return !!internal?.getEnabledPluginById?.(id);
}
