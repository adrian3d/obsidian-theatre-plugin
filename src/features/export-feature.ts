import { MarkdownView, type App, type TFile } from 'obsidian';
import { resolvePlayFrom } from '../assembler';
import { nameKey } from '../cast';
import { speakerAt } from '../character-card';
import { prepareExport, type ExportContext } from '../export-context';
import type { ExportFormat, PlayWriter } from '../exporters';
import type { TheatreHost } from '../host';
import { normalizeLayout, type SavedLayout } from '../layout';
import { ExportModal } from '../modals/export-modal';
import { writeEpub } from '../epub-exporter';
import { writeOdt } from '../odt-exporter';
import { writePdf } from '../pdf-exporter';
import { roleChoices } from '../script';
import { activePlayFile, type Feature } from './feature';
import { attempt } from '../ui/notify';

const nodePath = require('path') as typeof import('path');

const FORMATS: ExportFormat[] = ['odt', 'pdf', 'epub'];

function writers(host: Pick<TheatreHost, 'settings'>): Record<ExportFormat, PlayWriter> {
  return {
    odt: (ctx, path, options) => writeOdt(ctx, path, ctx.author || host.settings.authorName, options),
    pdf: writePdf,
    epub: (ctx, path, options) => writeEpub(ctx, path, ctx.author || host.settings.authorName, options),
  };
}

/** Exports ODT, PDF et EPUB, par la même fenêtre de mise en page. */
export const exportFeature: Feature = ({ plugin, app, host }) => {
  const write = writers(host);

  for (const format of FORMATS) {
    plugin.addCommand({
      id: `export-${format}`,
      name: `Exporter en ${format.toUpperCase()}…`,
      checkCallback: (checking: boolean) => {
        const file = activePlayFile(app);
        if (!file) return false;
        if (!checking) attempt('Préparation de l’export', () => openExport(app, host, file, format, write));
        return true;
      },
    });
  }

  plugin.addCommand({
    id: 'export-role',
    name: 'Exporter le texte d’un rôle…',
    checkCallback: (checking: boolean) => {
      const file = activePlayFile(app);
      if (!file) return false;
      if (!checking) attempt('Préparation de l’export', () => openExport(app, host, file, 'pdf', write, speakerUnderCursor(app) ?? ''));
      return true;
    },
  });
};

function speakerUnderCursor(app: App): string | null {
  const editor = app.workspace.getActiveViewOfType(MarkdownView)?.editor;
  return editor ? speakerAt(editor.getValue().split('\n'), editor.getCursor().line)?.name ?? null : null;
}

/**
 * `format` : celui proposé, la fenêtre laisse en choisir un autre ; `role` : texte d'un rôle demandé, '' laisse choisir
 * le premier personnage. La fenêtre reprend les choix du dernier export, le dossier de la même pièce.
 */
async function openExport(
  app: App, host: TheatreHost, file: TFile, format: ExportFormat, write: Record<ExportFormat, PlayWriter>, role: string | null = null,
): Promise<void> {
  const ctx = await prepareExport(app, file);
  const key = resolvePlayFrom(app, file).castFile?.path ?? file.path;
  new ExportModal(app, {
    ctx,
    format,
    role:         role === null ? null : chosenRole(ctx, role),
    typography:   host.settings.exportTypography,
    layout:       normalizeLayout(host.settings.exportLayout),
    sceneCast:    host.settings.exportSceneCast,
    characterList: host.settings.exportCharacterList,
    order:        host.settings.exportCharacterOrder,
    dir:          host.settings.exportDirs[key] ?? null,
    savedLayouts: host.settings.savedLayouts,
    saveLayouts:  (saved: SavedLayout[]) => {
      host.settings.savedLayouts = saved;
      void host.saveSettings();
    },
    confirm: (absolutePath, options, chosen) => {
      const { settings } = host;
      settings.exportLayout         = options.layout;
      settings.exportSceneCast      = options.includeSceneCast;
      settings.exportTypography     = options.frenchTypography;
      settings.exportDirs[key]      = nodePath.dirname(absolutePath);
      if (!options.role) {
        settings.exportCharacterList  = options.includeCharacterList;
        settings.exportCharacterOrder = options.characterListOrder;
      }
      void host.saveSettings();
      attempt(`Export ${chosen.toUpperCase()}`, () => write[chosen](ctx, absolutePath, options));
    },
  }).open();
}

/** Le personnage demandé s'il est de la pièce, sous la forme de la liste ; sinon le premier. */
function chosenRole(ctx: ExportContext, wanted: string): string | null {
  const roles = roleChoices(ctx.raw, ctx.cast);
  return roles.find(r => nameKey(r) === nameKey(wanted)) ?? roles[0] ?? null;
}
