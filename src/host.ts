import type { App } from 'obsidian';
import type { CharacterIndex } from './characters';
import type { Signal } from './signal';
import type { TheatreSettings } from './types';
import type { WritingTracker } from './writing-log';

/**
 * Ce que le plugin met à disposition des modules. Chacun n'en demande que la part qu'il utilise
 * (`Pick<TheatreHost, …>`) : il ne dépend ni de la classe du plugin, ni du reste.
 */
export interface TheatreHost {
  readonly app:        App;
  readonly settings:   TheatreSettings;
  readonly characters: CharacterIndex;
  readonly writing:    WritingTracker;
  readonly statusBar:  { request(): void } | null;
  /** Frappe, déplacement du curseur ou focus dans un éditeur. */
  readonly editorActivity: Signal;
  saveSettings(): Promise<void>;
  refreshEditorExtensions(): void;
}
