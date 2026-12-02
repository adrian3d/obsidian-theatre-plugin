import type { App } from 'obsidian';

/** Chemin absolu de la racine du coffre (API privée de l'adaptateur de bureau, stable en pratique). */
export function vaultBasePath(app: App): string {
  return (app.vault.adapter as { basePath?: string }).basePath ?? '';
}
