import { MarkdownView, Notice, type App, type TFile } from 'obsidian';
import { nameKey } from '../cast';
import { speakerAt } from '../character-card';
import { prepareExport, type ExportContext } from '../export-context';
import type { ExportFormat, PlayWriter } from '../exporters';
import type { TheatreHost } from '../host';
import { normalizeLayout, type SavedLayout } from '../layout';
import { ExportModal } from '../modals/export-modal';
import { writeOdt } from '../odt-exporter';
import { writePdf } from '../pdf-exporter';
import { roleChoices } from '../script';
import { activeMarkdownFile, type Feature } from './feature';

const FORMATS: ExportFormat[] = ['odt', 'pdf'];

function writers(host: Pick<TheatreHost, 'settings'>): Record<ExportFormat, PlayWriter> {
  return {
    odt: (ctx, path, options) => writeOdt(ctx, path, ctx.author || host.settings.authorName, options),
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

  plugin.addCommand({
    id: 'export-role',
    name: 'Exporter le texte d’un rôle…',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (!checking) void openExport(app, host, file, 'pdf', write.pdf, speakerUnderCursor(app) ?? '');
      return true;
    },
  });
};

function speakerUnderCursor(app: App): string | null {
  const editor = app.workspace.getActiveViewOfType(MarkdownView)?.editor;
  return editor ? speakerAt(editor.getValue().split('\n'), editor.getCursor().line)?.name ?? null : null;
}

/** `role` : texte d'un rôle demandé ; '' laisse choisir le premier personnage. */
async function openExport(
  app: App, host: TheatreHost, file: TFile, format: ExportFormat, write: PlayWriter, role: string | null = null,
): Promise<void> {
  try {
    const ctx = await prepareExport(app, file);
    new ExportModal(app, {
      ctx,
      format,
      role:         role === null ? null : chosenRole(ctx, role),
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

/** Le personnage demandé s'il est de la pièce, sous la forme de la liste ; sinon le premier. */
function chosenRole(ctx: ExportContext, wanted: string): string | null {
  const roles = roleChoices(ctx.raw, ctx.cast);
  return roles.find(r => nameKey(r) === nameKey(wanted)) ?? roles[0] ?? null;
}
