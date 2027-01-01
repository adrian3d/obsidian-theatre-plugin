import type { App, TFile } from 'obsidian';
import { playEntryFile, playTitle, resolvePlayFrom } from './assembler';
import { findNotes, type Note } from './notes';
import { ACT_RE, SCENE_RE } from './parser';
import { createPlaySnapshot } from './play-snapshot';

export interface NoteGroup {
  /** « Acte › Scène » où se trouvent les notes. */
  label: string;
  file:  string;
  notes: Note[];
}

export interface NotesData {
  title:    string;
  message?: string;
  total:    number;
  groups:   NoteGroup[];
}

/** Regroupe les notes d'un fichier sous l'acte et la scène qui les précèdent. */
function groupByScene(content: string, file: TFile, act: string | null, sceneFile = false): NoteGroup[] {
  const lines  = content.split('\n');
  const groups: NoteGroup[] = [];
  let currentAct   = act;
  let currentScene: string | null = sceneFile ? file.basename : null;
  let line = 0;

  for (const note of findNotes(content)) {
    for (; line < note.line; line++) {
      const t = lines[line].trim();
      const a = t.match(ACT_RE);
      const s = t.match(SCENE_RE);
      if (a) { currentAct = a[1]; currentScene = null; }
      if (s) currentScene = s[1];
    }
    const label = [currentAct, currentScene].filter(Boolean).join(' › ') || file.basename;
    const last  = groups[groups.length - 1];
    if (last && last.label === label) last.notes.push(note);
    else groups.push({ label, file: file.path, notes: [note] });
  }
  return groups;
}

export async function loadPlayNotes(app: App, file: TFile): Promise<NotesData> {
  const play  = resolvePlayFrom(app, file);
  const title = play.root ? await playTitle(app, play.root) : playEntryFile(app, file).basename;
  const snapshot = await createPlaySnapshot(app, play);
  const groups: NoteGroup[] = [];
  for (const f of play.files) {
    const content = snapshot.read(f);
    const act     = play.root && f.parent && f.parent !== play.root ? f.parent.name : null;
    groups.push(...groupByScene(content, f, act, play.root !== null));
  }
  const total = groups.reduce((n, g) => n + g.notes.length, 0);
  return total === 0
    ? { title, total, groups, message: 'Aucune note dans cette pièce. Écrivez-en avec %% … %% ou un encadré > [!note].' }
    : { title, total, groups };
}
