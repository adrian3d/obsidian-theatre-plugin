import type { LayoutOptions, SavedLayout } from './layout';
import type { ExportOptions } from './script';

export type BlockType =
  | 'title'
  | 'act'
  | 'scene'
  | 'character'
  | 'continuation'
  | 'stage'
  | 'rule'
  | 'text'
  | 'empty';

export interface Block {
  type: BlockType;
  raw: string;
  text: string;
  character?: string;
  dialogue?: string;
}

export interface TheatreSettings {
  characters: string[];
  autoDetectCharacters: boolean;
  authorName: string;
  editorFormatting: boolean;
  characterColors: boolean;
  lint: boolean;
  frenchQuotes: boolean;
  exportTypography: boolean;
  exportLayout: Partial<LayoutOptions> | null;
  savedLayouts: SavedLayout[];
  exportSceneCast: boolean | null;
  /** Liste des personnages du dernier export ; null : réglage par défaut de la fenêtre. */
  exportCharacterList: boolean | null;
  exportCharacterOrder: ExportOptions['characterListOrder'] | null;
  /** Dossier du dernier export de chaque pièce (clé : fichier de sa distribution). */
  exportDirs: Record<string, string>;
  statusBar: boolean;
  wordsPerMinute: number;
  dailyWordGoal: number;
  writingLog: Record<string, number>;
}

export const DEFAULT_SETTINGS: TheatreSettings = {
  characters: [],
  autoDetectCharacters: true,
  authorName: '',
  editorFormatting: true,
  characterColors: true,
  lint: true,
  frenchQuotes: true,
  exportTypography: true,
  exportLayout: null,
  savedLayouts: [],
  exportSceneCast: null,
  exportCharacterList: null,
  exportCharacterOrder: null,
  exportDirs: {},
  statusBar: true,
  wordsPerMinute: 130,
  dailyWordGoal: 0,
  writingLog: {},
};
