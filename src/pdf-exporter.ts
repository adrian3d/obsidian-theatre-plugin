import { exportDoneNotice } from './export-notice';
import type { ExportContext } from './export-context';
import { buildScript, type ExportOptions } from './script';
import { applyLayout, bands, BAND_SEPARATOR, type LaidItem, type LayoutOptions } from './layout';
import { layoutCss, laidToHtml } from './layout-html';
import { paginate, type PaginateConfig } from './pdf-paginate';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const fs   = require('fs')   as typeof import('fs');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const os   = require('os')   as typeof import('os');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const path = require('path') as typeof import('path');

const h = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function scriptToHtml(items: LaidItem[], title: string, o: LayoutOptions): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${h(title)}</title>`
    + `<style>${layoutCss(o, '')}</style></head><body>\n<div id="pages"></div>\n<div id="flow">\n${laidToHtml(items, o)}\n</div>\n</body></html>`;
}

/** Fenêtre Electron cachée : met en pages puis imprime en PDF, sans boîte d'impression. */
function hiddenWindow(): { webContents: any; loadFile(p: string): Promise<void>; destroy(): void } {
  let remote: any = null;
  try { remote = require('@electron/remote'); } catch { /* Obsidian ancien */ }
  remote ??= require('electron').remote;
  if (!remote?.BrowserWindow) throw new Error('export PDF indisponible dans cette version d’Obsidian.');
  return new remote.BrowserWindow({ show: false, webPreferences: { javascript: true } });
}

export async function writePdf(ctx: ExportContext, outputAbsPath: string, options: ExportOptions): Promise<void> {
  const finalPath = outputAbsPath.replace(/\.pdf$/i, '') + '.pdf';
  const o         = options.layout;
  const items     = applyLayout(buildScript(ctx.raw, ctx.cast, options, ctx.author), o);
  const html      = scriptToHtml(items, ctx.title, o);
  const config: PaginateConfig = {
    ...bands(o, items.some(i => i.kind === 'act')),
    title:        ctx.title,
    separator:    BAND_SEPARATOR,
    pageStyle:    o.pageNumberStyle,
    notes:        o.notesColumn > 0,
    sceneNewPage: o.sceneNewPage,
  };
  // Un fichier plutôt qu'une URL data: : une longue pièce dépasserait la taille maximale d'une URL.
  const tmp = path.join(os.tmpdir(), `theatre-writer-${Date.now()}.html`);
  fs.writeFileSync(tmp, html, 'utf8');

  const win = hiddenWindow();
  try {
    await win.loadFile(tmp);
    await win.webContents.executeJavaScript(`(${paginate.toString()})(${JSON.stringify(config)})`);
    const pdf: Uint8Array = await win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true });
    fs.mkdirSync(path.dirname(finalPath), { recursive: true });
    fs.writeFileSync(finalPath, Buffer.from(pdf));
  } finally {
    win.destroy();
    fs.rmSync(tmp, { force: true });
  }
  exportDoneNotice('pdf', finalPath);
}
