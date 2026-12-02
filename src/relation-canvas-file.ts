import { TFile, normalizePath, type App } from 'obsidian';
import { ensureFolder, resolvePlayFrom, safeFilename, sideFolderPath } from './assembler';
import { playGroupHues } from './character-hues';
import { groupKey } from './groups';
import { relationCanvas, type CanvasData } from './relation-canvas';
import { loadRelationMatrix } from './relations-query';
import { openAt } from './ui/open-at';

function parseCanvas(text: string): CanvasData | null {
  try {
    const data = JSON.parse(text) as CanvasData;
    return Array.isArray(data.nodes) ? data : null;
  } catch {
    return null;
  }
}

/** Moment choisi pour chaque carte, pour que sa mise à jour automatique le garde (le temps de la session). */
const moments = new Map<string, number>();

/**
 * Carte des relations dans Canvas, au moment choisi (`upTo` : rang de la scène ; `Infinity` : la fin ; absent : le dernier
 * moment choisi). Le fichier est réécrit, mais les personnages déplacés à la main gardent leur place.
 */
export async function updateRelationCanvas(app: App, from: TFile, upTo?: number): Promise<TFile> {
  const play   = resolvePlayFrom(app, from);
  const data   = await loadRelationMatrix(app, from);
  const carnet = sideFolderPath(play, 'Carnet');
  await ensureFolder(app, carnet);
  const path     = normalizePath(`${carnet}/Relations.canvas`);
  const existing = app.vault.getAbstractFileByPath(path);
  const current  = existing instanceof TFile ? await app.vault.read(existing) : null;
  const previous = current === null ? null : parseCanvas(current);

  if (upTo !== undefined) moments.set(path, upTo);
  const moment = Math.min(moments.get(path) ?? data.scenes.length - 1, data.scenes.length - 1);

  const sheetsFolder = sideFolderPath(play, 'Personnages');
  const names  = [...data.characters, ...data.links.flatMap(l => [l.from, l.to])];
  const sheets = Object.fromEntries(names.flatMap(name => {
    const sheet = normalizePath(`${sheetsFolder}/${safeFilename(name)}.md`);
    return app.vault.getAbstractFileByPath(sheet) instanceof TFile ? [[name, sheet]] : [];
  }));
  const hues      = playGroupHues(app, play).groups;
  const groupHues = Object.fromEntries(data.characters.flatMap((name, i) => {
    const group = data.groups[i];
    const hue   = group === null ? undefined : hues.get(groupKey(group));
    return hue === undefined ? [] : [[name, hue]];
  }));
  const canvas = relationCanvas({ characters: data.characters, steps: data.steps, links: data.links, sheets, groupHues }, moment, previous);
  const json   = JSON.stringify(canvas, null, '\t');

  if (!(existing instanceof TFile)) return app.vault.create(path, json);
  if (json !== current) await app.vault.modify(existing, json);
  return existing;
}

export async function writeRelationCanvas(app: App, from: TFile, upTo?: number): Promise<void> {
  await openAt(app, await updateRelationCanvas(app, from, upTo ?? Infinity));
}
