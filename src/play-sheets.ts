import { TFolder, type App, type TFile } from 'obsidian';
import { sideFolderPath, sortedMdFiles, type PlayInfo } from './assembler';

export interface PlaySheet {
  /** La propriété `personnage`, sinon le nom du fichier. */
  character:   string;
  file:        TFile;
  frontmatter: Record<string, unknown>;
}

/** Les fiches personnages de la pièce, avec leurs propriétés. */
export function playSheets(app: App, play: PlayInfo): PlaySheet[] {
  const folder = app.vault.getAbstractFileByPath(sideFolderPath(play, 'Personnages'));
  if (!(folder instanceof TFolder)) return [];
  return sortedMdFiles(folder).map(file => {
    const frontmatter = (app.metadataCache.getFileCache(file)?.frontmatter ?? {}) as Record<string, unknown>;
    const declared    = frontmatter.personnage;
    const character   = typeof declared === 'string' && declared.trim() ? declared.trim() : file.basename;
    return { character, file, frontmatter };
  });
}
