import { TFile, TFolder, type App } from 'obsidian';
import { editorContent, playTitle, resolvePlayFrom, sideFolderPath, sortedMdFiles, type PlayInfo } from './assembler';
import { loadPresence, type PlayScene, type PresenceResult } from './presence-query';
import { LINK_KINDS, findRelationMarkers, initialRapports, linkTargets, type FixedLink, type RelationStep } from './relations';
import { nameKey } from './cast';
import { speakerSequence } from './relation-matrix';

export interface RelationsData {
  title:      string;
  /** Personnages de la pièce, distribution d'abord. */
  characters: string[];
  scenes:     { title: string; file: string; line: number | null }[];
  links:      FixedLink[];
  /** Rapports dans l'ordre de la pièce, ceux du lever du rideau d'abord. */
  steps:      RelationStep[];
}

export const CURTAIN = 'Au lever du rideau';

const read = async (app: App, f: TFile) => editorContent(app, f) ?? await app.vault.cachedRead(f);

/** Rang de la scène d'un repère : la scène du fichier (pièce découpée), ou la dernière ouverte avant lui (fichier seul). */
function sceneIndex(scenes: PlayScene[], file: TFile, line: number): number {
  let index = -1;
  scenes.forEach((s, i) => {
    if (s.file !== file) return;
    if (s.line === null) { if (index < 0) index = i; return; }
    if (s.line <= line) index = i;
  });
  return index;
}

async function sceneSteps(app: App, play: PlayInfo, presence: PresenceResult): Promise<RelationStep[]> {
  const { data, scenes } = presence;
  const speaks = (name: string, scene: number) =>
    (data.rows.find(r => nameKey(r.name) === nameKey(name))?.replies[scene] ?? 0) > 0;
  const steps: RelationStep[] = [];
  for (const file of play.files) {
    for (const m of findRelationMarkers(await read(app, file))) {
      const scene  = sceneIndex(scenes, file, m.line);
      const absent = scene < 0 ? [] : [m.from, m.to].filter(n => !speaks(n, scene));
      steps.push({ ...m, scene, sceneTitle: scene < 0 ? CURTAIN : data.scenes[scene].title, file: file.path, absent });
    }
  }
  return steps;
}

async function sheetRelations(app: App, play: PlayInfo): Promise<{ links: FixedLink[]; steps: RelationStep[] }> {
  const folder = app.vault.getAbstractFileByPath(sideFolderPath(play, 'Personnages'));
  const links: FixedLink[] = [];
  const steps: RelationStep[] = [];
  if (!(folder instanceof TFolder)) return { links, steps };
  for (const sheet of sortedMdFiles(folder)) {
    const fm        = app.metadataCache.getFileCache(sheet)?.frontmatter;
    const character = typeof fm?.personnage === 'string' && fm.personnage.trim() ? fm.personnage.trim() : sheet.basename;
    for (const kind of Object.keys(LINK_KINDS)) {
      for (const to of linkTargets(fm?.[kind])) links.push({ from: character, to, kind });
    }
    for (const r of initialRapports(await app.vault.cachedRead(sheet), character)) {
      steps.push({ ...r, scene: -1, sceneTitle: CURTAIN, file: sheet.path, line: null, absent: [] });
    }
  }
  return { links, steps };
}

/** Relations de la pièce, à partir de la présence déjà calculée (le tableau de présence, la fiche). */
export async function buildRelations(app: App, play: PlayInfo, presence: PresenceResult, title: string): Promise<RelationsData> {
  const sheets   = await sheetRelations(app, play);
  const inScenes = await sceneSteps(app, play, presence);
  return {
    title,
    characters: presence.data.rows.map(r => r.name),
    scenes:     presence.scenes.map((s, i) => ({ title: presence.data.scenes[i].title, file: s.file.path, line: s.line })),
    links:      sheets.links,
    steps:      [...sheets.steps, ...inScenes].sort((a, b) => a.scene - b.scene || (a.line ?? -1) - (b.line ?? -1)),
  };
}

export async function loadRelations(app: App, from: TFile): Promise<RelationsData> {
  const play   = resolvePlayFrom(app, from);
  const anchor = play.castFile ?? play.files[0];
  const title  = play.root ? await playTitle(app, play.root) : anchor.basename;
  return buildRelations(app, play, await loadPresence(app, anchor, false), title);
}

export interface MatrixData extends RelationsData {
  replies:   Record<string, number[]>;
  sequences: string[][];
}

/** Relations, plus de quoi compter scènes partagées et répliques échangées : la matrice et la carte. */
export async function loadRelationMatrix(app: App, from: TFile): Promise<MatrixData> {
  const play     = resolvePlayFrom(app, from);
  const anchor   = play.castFile ?? play.files[0];
  const title    = play.root ? await playTitle(app, play.root) : anchor.basename;
  const presence = await loadPresence(app, anchor, false);
  return {
    ...await buildRelations(app, play, presence, title),
    replies:   Object.fromEntries(presence.data.rows.map(r => [r.name, r.replies])),
    sequences: presence.scenes.map(s => speakerSequence(s.content)),
  };
}
