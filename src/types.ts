export type BlockType =
  | 'title'
  | 'act'
  | 'scene'
  | 'character'
  | 'stage'
  | 'text'
  | 'empty';

export interface Block {
  type: BlockType;
  raw: string;  // original line
  text: string; // cleaned text
  character?: string;
  dialogue?: string;
}

export interface TheatreSettings {
  characters: string[];
  autoDetectCharacters: boolean;
  authorName: string;
}

export const DEFAULT_SETTINGS: TheatreSettings = {
  characters: [],
  autoDetectCharacters: true,
  authorName: '',
};
