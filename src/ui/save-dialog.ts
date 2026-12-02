import type { ExportFormat } from '../exporters';

interface ElectronDialog {
  showSaveDialog(options: Record<string, unknown>): Promise<{ canceled: boolean; filePath?: string }>;
}

const FILTERS: Record<ExportFormat, { label: string; filter: string }> = {
  odt: { label: 'ODT', filter: 'OpenDocument Text' },
  pdf: { label: 'PDF', filter: 'Document PDF' },
  epub: { label: 'EPUB', filter: 'Livre numérique EPUB' },
};

/** electron.remote avant Obsidian 1.0, @electron/remote ensuite. */
function electronDialogs(): ElectronDialog[] {
  const found: ElectronDialog[] = [];
  try { const d = require('electron').remote?.dialog; if (d) found.push(d); } catch { /* absent */ }
  try { const d = require('@electron/remote').dialog; if (d) found.push(d); } catch { /* absent */ }
  return found;
}

/** Dialogue natif « Enregistrer sous » ; null si l'utilisateur annule ou si aucun n'est disponible. */
export async function showNativeSaveDialog(defaultPath: string, format: ExportFormat): Promise<string | null> {
  for (const dialog of electronDialogs()) {
    const result = await dialog.showSaveDialog({
      title:      `Enregistrer la pièce en ${FILTERS[format].label}`,
      defaultPath,
      filters:    [{ name: FILTERS[format].filter, extensions: [format] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    });
    if (!result.canceled && result.filePath) return result.filePath;
  }
  return null;
}
