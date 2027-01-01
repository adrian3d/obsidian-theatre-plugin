import { TFile, TFolder, type App } from 'obsidian';
import { resolvePlayFrom, sideFolderPath, sortedMdFiles, type PlayInfo } from './assembler';
import { nameKey } from './cast';
import { analyseCasting, CASTING_PAGE, issueMessage, readCasting, type ActorCell, type CastingIssueKind } from './casting';
import { loadPresence, type PlayScene, type PresenceData } from './presence-query';
import { formatDuration } from './stats';
import type { TheatreSettings } from './types';

type CastingSettings = Pick<TheatreSettings, 'characterColors' | 'wordsPerMinute'>;

export interface CastingData {
  title:    string;
  message?: string;
  /** Hypothèse affichée, null tant qu'aucune page n'existe. */
  page:     string | null;
  pages:    { path: string; name: string }[];
  scenes:   PresenceData['scenes'];
  acts:     PresenceData['acts'];
  roles:    { name: string; hue: number | null; actor: string | null; replies: number }[];
  actors:   { name: string; roles: string[]; replies: number; words: number; duration: string; scenes: number; pct: number; width: number; cells: ActorCell[] }[];
  issues:   { kind: CastingIssueKind; message: string; scene: number }[];
  unknown:  string[];
}

export interface CastingResult {
  data:   CastingData;
  scenes: PlayScene[];
  scope:  string;
}

/** Les hypothèses : les pages du carnet dont le nom commence par « Répartition des rôles ». */
export function castingPages(app: App, play: PlayInfo): TFile[] {
  const carnet = app.vault.getAbstractFileByPath(sideFolderPath(play, 'Carnet'));
  if (!(carnet instanceof TFolder)) return [];
  return sortedMdFiles(carnet)
    .filter(f => f.basename.startsWith(CASTING_PAGE))
    .sort((a, b) => a.basename.localeCompare(b.basename, undefined, { numeric: true, sensitivity: 'base' }));
}

export function isCastingPage(app: App, file: TFile): boolean {
  return file.basename.startsWith(CASTING_PAGE) && file.parent?.path === sideFolderPath(resolvePlayFrom(app, file), 'Carnet');
}

export async function loadCasting(app: App, file: TFile, settings: CastingSettings, pagePath: string | null): Promise<CastingResult> {
  const presence = await loadPresence(app, file, settings.characterColors);
  const pages    = castingPages(app, presence.snapshot.play);
  const page     = pages.find(p => p.path === pagePath) ?? pages[0] ?? null;
  const { title, message, scenes, acts, rows } = presence.data;
  const base: CastingData = {
    title, message, scenes, acts,
    page:    page?.path ?? null,
    pages:   pages.map(p => ({ path: p.path, name: p.basename })),
    roles:   [], actors: [], issues: [], unknown: [],
  };
  if (message) return { ...presence, data: base };

  const casting  = readCasting(page ? app.metadataCache.getFileCache(page)?.frontmatter : null);
  const analysis = analyseCasting(presence.scenes, rows, casting, presence.parsedScenes);
  const words    = rows.reduce((n, r) => n + r.words.reduce((a, w) => a + w, 0), 0) || 1;
  const maxWords = Math.max(1, ...analysis.actors.map(a => a.words));
  const data: CastingData = {
    ...base,
    roles:   rows.map(r => ({ name: r.name, hue: r.hue, actor: casting.get(nameKey(r.name)) ?? null, replies: r.total })),
    actors:  analysis.actors.map(a => ({
      name:     a.actor,
      roles:    a.roles,
      replies:  a.replies,
      words:    a.words,
      duration: formatDuration(a.words, settings.wordsPerMinute),
      scenes:   a.scenes,
      pct:      Math.round((a.words / words) * 100),
      width:    Math.round((a.words / maxWords) * 100),
      cells:    a.cells,
    })),
    issues:  analysis.issues.map(i => ({ kind: i.kind, message: issueMessage(i), scene: i.scene })),
    unknown: analysis.unknown,
  };
  return { ...presence, data };
}
