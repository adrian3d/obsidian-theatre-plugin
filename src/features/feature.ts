import type { App, Plugin } from 'obsidian';
import type { TheatreHost } from '../host';

/** Ce dont une fonctionnalité a besoin pour s'enregistrer : le plugin d'Obsidian et les services du plugin. */
export interface FeatureContext {
  readonly plugin: Plugin;
  readonly app:    App;
  readonly host:   TheatreHost;
}

/** Une fonctionnalité déclare ses commandes, menus, vues et événements ; ajouter une fonctionnalité ne touche pas aux autres. */
export type Feature = (ctx: FeatureContext) => void;

/** Fichier Markdown actif, condition de la plupart des commandes. */
export function activeMarkdownFile(app: App) {
  const file = app.workspace.getActiveFile();
  return file && file.extension === 'md' ? file : null;
}

/** Plugin du cœur d'Obsidian (Bases, Canvas…) actif : ils sont désactivables, les commandes qui s'en servent s'effacent sinon. */
export function corePluginEnabled(app: App, id: string): boolean {
  const internal = (app as unknown as { internalPlugins?: { getEnabledPluginById?: (id: string) => unknown } }).internalPlugins;
  return !!internal?.getEnabledPluginById?.(id);
}
