import { Notice } from 'obsidian';
import type { ExportContext } from './export-context';
import { buildScript, type ExportOptions, type ScriptItem } from './script';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const fs   = require('fs')   as typeof import('fs');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const os   = require('os')   as typeof import('os');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const path = require('path') as typeof import('path');

const h = (s: string) => s
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const inline = (s: string) => h(s)
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\*([^*]+)\*/g, '<em>$1</em>');

// Mêmes proportions que les styles Theatre* de l'export ODT.
const CSS = `
@page { size: A4; margin: 3cm 3cm 2.5cm; }
body { font-family: "Liberation Serif", "Times New Roman", Georgia, serif; font-size: 12pt; line-height: 1.5; color: #000; }
p, h1, h2, h3 { margin: 0; }
.title { text-align: center; font-size: 22pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.12cm; margin: 3cm 0 1.5cm; }
.cast-heading { text-align: center; font-size: 14pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.1cm; margin: 2cm 0 0.8cm; }
.cast-item { text-align: center; font-style: italic; margin: 0.15cm 0; }
.act { break-before: page; text-align: center; font-size: 16pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.08cm; margin-bottom: 0.8cm; }
.scene { text-align: center; font-size: 13pt; font-style: italic; font-weight: bold; margin: 1cm 0 0.6cm; break-after: avoid; }
.scene-cast { text-align: center; font-size: 10pt; font-style: italic; color: #666; letter-spacing: 0.04cm; margin-bottom: 0.5cm; }
.character { margin: 0.5cm 0 0 5cm; font-size: 11pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.05cm; break-after: avoid; }
.dialogue { margin: 0 3cm 0.3cm 5cm; }
.stage { text-align: center; font-size: 10pt; font-style: italic; color: #666; margin: 0.4cm 2cm; }
.text { margin-bottom: 0.2cm; }
`;

const TAG: Record<Exclude<ScriptItem['kind'], 'dialogue' | 'text'>, [string, string]> = {
  title:           ['h1', 'title'],
  charListHeading: ['h2', 'cast-heading'],
  charListItem:    ['p', 'cast-item'],
  act:             ['h2', 'act'],
  scene:           ['h3', 'scene'],
  sceneCast:       ['p', 'scene-cast'],
  character:       ['p', 'character'],
  stage:           ['p', 'stage'],
};

export function scriptToHtml(items: ScriptItem[], title: string): string {
  const body = items.map(item => {
    switch (item.kind) {
      case 'dialogue': return `<p class="dialogue">${item.lines.map(inline).join('<br>')}</p>`;
      case 'text':     return `<p class="text">${inline(item.text)}</p>`;
      default: {
        const [tag, cls] = TAG[item.kind];
        return `<${tag} class="${cls}">${h(item.text)}</${tag}>`;
      }
    }
  }).join('\n');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${h(title)}</title>`
    + `<style>${CSS}</style></head><body>\n${body}\n</body></html>`;
}

/** Fenêtre Electron cachée : imprime le HTML en PDF sans passer par la boîte d'impression. */
function hiddenWindow(): { webContents: any; loadFile(p: string): Promise<void>; destroy(): void } {
  let remote: any = null;
  try { remote = require('@electron/remote'); } catch { /* Obsidian ancien */ }
  remote ??= require('electron').remote;
  if (!remote?.BrowserWindow) throw new Error('export PDF indisponible dans cette version d’Obsidian.');
  return new remote.BrowserWindow({ show: false, webPreferences: { javascript: false } });
}

export async function writePdf(ctx: ExportContext, outputAbsPath: string, options: ExportOptions): Promise<void> {
  const finalPath = outputAbsPath.replace(/\.pdf$/i, '') + '.pdf';
  const html      = scriptToHtml(buildScript(ctx.raw, ctx.cast, options), ctx.title);
  // Un fichier plutôt qu'une URL data: : une longue pièce dépasserait la taille maximale d'une URL.
  const tmp = path.join(os.tmpdir(), `theatre-writer-${Date.now()}.html`);
  fs.writeFileSync(tmp, html, 'utf8');

  const win = hiddenWindow();
  try {
    await win.loadFile(tmp);
    const pdf: Uint8Array = await win.webContents.printToPDF({
      preferCSSPageSize:   true,
      printBackground:     true,
      displayHeaderFooter: true,
      headerTemplate:      '<span></span>',
      footerTemplate:      '<div style="width:100%;text-align:center;font:9pt serif;color:#666"><span class="pageNumber"></span></div>',
    });
    fs.mkdirSync(path.dirname(finalPath), { recursive: true });
    fs.writeFileSync(finalPath, Buffer.from(pdf));
  } finally {
    win.destroy();
    fs.rmSync(tmp, { force: true });
  }
  new Notice(`✅ Export PDF : ${path.basename(finalPath)}`);
}
