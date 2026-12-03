import { MarkdownView, type App, type Plugin, type TFile } from 'obsidian';
import { resolvePlay, sidePlay } from '../assembler';
import { CHARACTER_RE } from '../parser';
import type { TheatreHost } from '../host';
import { PlayFileView } from '../ui/play-file-view';

/** Ce dont une fonctionnalité a besoin pour s'enregistrer : le plugin d'Obsidian et les services du plugin. */
export interface FeatureContext {
  readonly plugin: Plugin;
  readonly app:    App;
  readonly host:   TheatreHost;
}

/** Une fonctionnalité déclare ses commandes, menus, vues et événements ; ajouter une fonctionnalité ne touche pas aux autres. */
export type Feature = (ctx: FeatureContext) => void;

/**
 * Fichier actif d'une pièce, condition des commandes de la pièce : elles ne sont pas proposées dans une note
 * qui n'a rien d'une pièce. Est d'une pièce :
 * - un fichier de ses dossiers annexes (fiche, page du carnet, tableau Bases, carte Canvas, version) ;
 * - une note Markdown aux mêmes critères que les documents de théâtre de l'éditeur : `personnages:`, index de pièce,
 *   ou au moins deux répliques ;
 * - le fichier d'où l'onglet actif d'une vue de la pièce (présence, matrice, répartition…) a été ouvert.
 * Un fichier qui n'est pas du Markdown est remplacé par celui de la pièce.
 */
export function activePlayFile(app: App): TFile | null {
  const view = app.workspace.getActiveViewOfType(PlayFileView);
  if (view) return view.playFile();
  const file = app.workspace.getActiveFile();
  if (!file) return null;
  const side = sidePlay(app, file);
  if (side) return file.extension === 'md' ? file : side.castFile ?? side.files[0] ?? null;
  if (file.extension !== 'md') return null;
  const play = resolvePlay(app, file);
  if (play.indexed || play.castFile && app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages) return file;
  const editor = app.workspace.getActiveViewOfType(MarkdownView);
  const text   = editor?.file === file ? editor.getViewData() : '';
  return text.split('\n').filter(line => CHARACTER_RE.test(line.trim())).length >= 2 ? file : null;
}

/** Plugin du cœur d'Obsidian (Bases, Canvas…) actif : ils sont désactivables, les commandes qui s'en servent s'effacent sinon. */
export function corePluginEnabled(app: App, id: string): boolean {
  const internal = (app as unknown as { internalPlugins?: { getEnabledPluginById?: (id: string) => unknown } }).internalPlugins;
  return !!internal?.getEnabledPluginById?.(id);
}
