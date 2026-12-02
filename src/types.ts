import type { LayoutOptions, SavedLayout } from './layout';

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
  statusBar: true,
  wordsPerMinute: 130,
  dailyWordGoal: 0,
  writingLog: {},
};
