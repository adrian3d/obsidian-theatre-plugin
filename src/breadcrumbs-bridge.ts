import type { App } from 'obsidian';
import { addKinship, type BreadcrumbsSettings } from './breadcrumbs';

/** La part du plugin Breadcrumbs dont on se sert : ses réglages, leur enregistrement, la reconstruction du graphe. */
export interface BreadcrumbsPlugin {
  settings:     BreadcrumbsSettings;
  saveSettings: () => Promise<void>;
  rebuildGraph: () => Promise<void>;
}

/** Breadcrumbs, s'il est installé et activé, et qu'il expose ce qu'on attend de lui ; sinon null. */
export function breadcrumbsPlugin(app: App): BreadcrumbsPlugin | null {
  const plugins = (app as unknown as { plugins?: { enabledPlugins?: Set<string>; getPlugin?: (id: string) => unknown } }).plugins;
  if (!plugins?.enabledPlugins?.has('breadcrumbs')) return null;
  const plugin = plugins.getPlugin?.('breadcrumbs') as Partial<BreadcrumbsPlugin> | null | undefined;
  const ok = !!plugin?.settings?.edge_fields && !!plugin.settings.edge_field_groups && !!plugin.settings.implied_relations?.transitive
    && typeof plugin.saveSettings === 'function' && typeof plugin.rebuildGraph === 'function';
  return ok ? plugin as BreadcrumbsPlugin : null;
}

/** Breadcrumbs apprend les champs de parenté des fiches ; ses autres réglages restent tels quels. */
export async function teachKinship(plugin: BreadcrumbsPlugin): Promise<void> {
  addKinship(plugin.settings);
  await plugin.saveSettings();
  await plugin.rebuildGraph();
}
