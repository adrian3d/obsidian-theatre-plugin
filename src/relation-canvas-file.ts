import { TFile, normalizePath, type App } from 'obsidian';
import { ensureFolder, resolvePlayFrom, safeFilename, sideFolderPath } from './assembler';
import { relationCanvas, type CanvasData } from './relation-canvas';
import { loadRelationMatrix } from './relations-query';

function parseCanvas(text: string): CanvasData | null {
  try {
    const data = JSON.parse(text) as CanvasData;
    return Array.isArray(data.nodes) ? data : null;
  } catch {
    return null;
  }
}

/**
 * Carte des relations dans Canvas, au moment choisi (`upTo` : rang de la scène ; la fin par défaut).
 * Le fichier est réécrit, mais les personnages déplacés à la main gardent leur place.
 */
export async function writeRelationCanvas(app: App, from: TFile, upTo?: number): Promise<void> {
  const play   = resolvePlayFrom(app, from);
  const data   = await loadRelationMatrix(app, from);
  const carnet = sideFolderPath(play, 'Carnet');
  await ensureFolder(app, carnet);
  const path     = normalizePath(`${carnet}/Relations.canvas`);
  const existing = app.vault.getAbstractFileByPath(path);
  const previous = existing instanceof TFile ? parseCanvas(await app.vault.read(existing)) : null;

  const sheetsFolder = sideFolderPath(play, 'Personnages');
  const names  = [...data.characters, ...data.links.flatMap(l => [l.from, l.to])];
  const sheets = Object.fromEntries(names.flatMap(name => {
    const sheet = normalizePath(`${sheetsFolder}/${safeFilename(name)}.md`);
    return app.vault.getAbstractFileByPath(sheet) instanceof TFile ? [[name, sheet]] : [];
  }));
  const canvas = relationCanvas({ characters: data.characters, steps: data.steps, links: data.links, sheets }, upTo ?? data.scenes.length - 1, previous);
  const json   = JSON.stringify(canvas, null, '\t');

  const file = existing instanceof TFile ? existing : await app.vault.create(path, json);
  if (existing instanceof TFile) await app.vault.modify(existing, json);
  await app.workspace.getLeaf('tab').openFile(file);
}
