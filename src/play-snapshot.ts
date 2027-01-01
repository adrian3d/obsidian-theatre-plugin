import type { App, TFile } from 'obsidian';
import { openEditorContents, type PlayInfo } from './assembler';

/** Textes d’une pièce lus une fois pour toute une chaîne de requêtes. */
export interface PlaySnapshot {
  readonly play: PlayInfo;
  readonly contents: ReadonlyMap<string, string>;
  read(file: TFile): string;
}

/** Lit les scènes une fois, en privilégiant les éditeurs ouverts plutôt que le disque. */
export async function createPlaySnapshot(app: App, play: PlayInfo): Promise<PlaySnapshot> {
  const paths = new Set(play.files.map(file => file.path));
  const live = openEditorContents(app, paths);
  const contents = new Map<string, string>();
  await Promise.all(play.files.map(async file => {
    contents.set(file.path, live.get(file.path) ?? await app.vault.cachedRead(file));
  }));

  return {
    play,
    contents,
    read(file: TFile): string {
      const content = contents.get(file.path);
      if (content === undefined) throw new Error(`Fichier absent du snapshot : ${file.path}`);
      return content;
    },
  };
}
