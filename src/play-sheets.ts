import { TFolder, type App, type TFile } from 'obsidian';
import { sideFolderPath, sortedMdFiles, type PlayInfo } from './assembler';
import { nameKey } from './cast';
import { groupValue } from './groups';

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

/** Le groupe de chaque fiche, par `nameKey` du personnage. */
export function sheetGroups(sheets: PlaySheet[]): Map<string, string | null> {
  return new Map(sheets.map(s => [nameKey(s.character), groupValue(s.frontmatter.groupe)]));
}
