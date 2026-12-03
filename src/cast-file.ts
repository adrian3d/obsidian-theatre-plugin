import type { App, TFile } from 'obsidian';
import { editorContent, resolvePlay, type PlayInfo } from './assembler';
import { addToCastValue, castProposals, nameKey, parseCast } from './cast';
import { splitFrontmatter } from './parser';

export function playCast(app: App, play: PlayInfo) {
  return parseCast(play.castFile && app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages);
}

/** Ajoute le personnage à la distribution (`personnages:` de la pièce) ; faux s'il y était déjà ou si la pièce n'a pas où l'écrire. */
export async function addToCast(app: App, play: PlayInfo, name: string): Promise<boolean> {
  if (!play.castFile || playCast(app, play).some(m => nameKey(m.name) === nameKey(name))) return false;
  await app.fileManager.processFrontMatter(play.castFile, fm => {
    fm.personnages = addToCastValue(fm.personnages, name);
  });
  return true;
}

/** Ceux qui parlent dans ce fichier de la pièce sans être dans la distribution ; rien si la pièce n'en déclare pas. */
export async function speakersOutsideCast(app: App, file: TFile): Promise<{ play: PlayInfo; names: string[] } | null> {
  const play = resolvePlay(app, file);
  if (!play.castFile || !play.files.some(f => f.path === file.path)) return null;
  const content = editorContent(app, file) ?? await app.vault.cachedRead(file);
  const names   = castProposals(splitFrontmatter(content).body, playCast(app, play));
  return names.length ? { play, names } : null;
}
