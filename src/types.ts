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
}

export const DEFAULT_SETTINGS: TheatreSettings = {
  characters: [],
  autoDetectCharacters: true,
  authorName: '',
};
