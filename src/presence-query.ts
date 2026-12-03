import { TFile, type App } from 'obsidian';
import { editorContent, playEntryFile, playScope, playTitle, resolvePlayFrom } from './assembler';
import { hueFor, nameKey, parseCast } from './cast';
import { playGroupHues } from './character-hues';
import { sceneNumberOf } from './numbering';
import { splitFrontmatter, SCENE_RE } from './parser';
import { buildPresence, splitScenes, type SceneText } from './presence';
import { playSheets, sheetGroups } from './play-sheets';

export interface PresenceData {
  title:    string;
  message?: string;
  scenes:   { short: string; title: string; replies: number }[];
  acts:     { title: string; span: number }[];
  /** `group` : la propriété `groupe` de sa fiche. */
  rows:     { name: string; hue: number | null; group: string | null; replies: number[]; words: number[]; total: number }[];
  maxWords: number;
}

/** Scène et endroit où l'ouvrir : son fichier, et sa ligne dans une pièce en un seul fichier. */
export interface PlayScene extends SceneText {
  file: TFile;
  line: number | null;
}

export interface PresenceResult {
  data:   PresenceData;
  scenes: PlayScene[];
  /** Préfixe des chemins de la pièce découpée, '' pour un fichier seul. */
  scope:  string;
}

async function readScenes(app: App, file: TFile): Promise<PlayScene[]> {
  const play = resolvePlayFrom(app, file);
  const read = async (f: TFile) => editorContent(app, f) ?? await app.vault.cachedRead(f);

  if (!play.root) return splitScenes(await read(file)).map(s => ({ ...s, file, line: s.line }));
  const root = play.root;
  return Promise.all(play.files.map(async f => {
    const body = splitFrontmatter(await read(f)).body;
    const head = body.split('\n').find(l => SCENE_RE.test(l.trim()));
    return {
      act:     f.parent && f.parent !== root ? f.parent.name : null,
      title:   head ? head.trim().match(SCENE_RE)![1] : f.basename,
      content: body,
      file:    f,
      line:    null,
    };
  }));
}

function actSpans(scenes: PlayScene[]): PresenceData['acts'] {
  const acts: PresenceData['acts'] = [];
  for (const s of scenes) {
    const last = acts[acts.length - 1];
    if (last && last.title === (s.act ?? '')) last.span++;
    else acts.push({ title: s.act ?? '', span: 1 });
  }
  return acts.some(a => a.title) ? acts : [];
}

export async function loadPresence(app: App, from: TFile, colors: boolean): Promise<PresenceResult> {
  const file   = playEntryFile(app, from);
  const empty  = { scenes: [], acts: [], rows: [], maxWords: 0 };
  const play   = resolvePlayFrom(app, file);
  const title  = play.root ? await playTitle(app, play.root) : file.basename;
  const scope  = playScope(play);
  const scenes = await readScenes(app, file);
  if (scenes.length === 0) {
    return { data: { ...empty, title, message: 'Aucune scène (###) dans cette pièce.' }, scenes, scope };
  }

  const declared = play.castFile && app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages;
  const presence = buildPresence(scenes, parseCast(declared).map(m => m.name));
  const sheets   = playSheets(app, play);
  const groups   = sheetGroups(sheets);
  const hues     = playGroupHues(app, play, sheets).members;
  const data: PresenceData = {
    title,
    scenes: scenes.map((s, i) => ({
      short:   String(sceneNumberOf(s.title) ?? i + 1),
      title:   s.act ? `${s.act} › ${s.title}` : s.title,
      replies: presence.rows.reduce((n, r) => n + r.replies[i], 0),
    })),
    acts:     actSpans(scenes),
    rows:     presence.rows.map(r => ({ ...r, hue: colors ? hues.get(nameKey(r.name)) ?? hueFor(r.name) : null, group: groups.get(nameKey(r.name)) ?? null })),
    maxWords: presence.maxWords,
  };
  return { data, scenes, scope };
}
