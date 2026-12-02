import { Notice, type App, type TFile } from 'obsidian';
import { prepareExport } from '../export-context';
import type { ExportFormat, PlayWriter } from '../exporters';
import type { TheatreHost } from '../host';
import { normalizeLayout, type SavedLayout } from '../layout';
import { ExportModal } from '../modals/export-modal';
import { writeOdt } from '../odt-exporter';
import { writePdf } from '../pdf-exporter';
import { activeMarkdownFile, type Feature } from './feature';

const FORMATS: ExportFormat[] = ['odt', 'pdf'];

function writers(host: Pick<TheatreHost, 'settings'>): Record<ExportFormat, PlayWriter> {
  return {
    odt: (ctx, path, options) => writeOdt(ctx, path, host.settings.authorName, options),
    pdf: writePdf,
  };
}

/** Exports ODT et PDF, par la même fenêtre de mise en page. */
export const exportFeature: Feature = ({ plugin, app, host }) => {
  const write = writers(host);

  for (const format of FORMATS) {
    plugin.addCommand({
      id: `export-${format}`,
      name: `Exporter en ${format.toUpperCase()}…`,
      checkCallback: (checking: boolean) => {
        const file = activeMarkdownFile(app);
        if (!file) return false;
        if (!checking) void openExport(app, host, file, format, write[format]);
        return true;
      },
    });
  }
};

async function openExport(app: App, host: TheatreHost, file: TFile, format: ExportFormat, write: PlayWriter): Promise<void> {
  try {
    const ctx = await prepareExport(app, file);
    new ExportModal(app, {
      ctx,
      format,
      typography:   host.settings.exportTypography,
      layout:       normalizeLayout(host.settings.exportLayout),
      sceneCast:    host.settings.exportSceneCast,
      savedLayouts: host.settings.savedLayouts,
      saveLayouts:  (saved: SavedLayout[]) => {
        host.settings.savedLayouts = saved;
        void host.saveSettings();
      },
      confirm: (absolutePath, options) => {
        host.settings.exportLayout    = options.layout;
        host.settings.exportSceneCast = options.includeSceneCast;
        void host.saveSettings();
        write(ctx, absolutePath, options).catch(err => {
          console.error(`[Théâtre Writer] Erreur export ${format.toUpperCase()}:`, err);
          new Notice(`Export ${format.toUpperCase()} impossible : ${(err as Error).message}`);
        });
      },
    }).open();
  } catch (err) {
    console.error('[Théâtre Writer] Erreur préparation export:', err);
  }
}
