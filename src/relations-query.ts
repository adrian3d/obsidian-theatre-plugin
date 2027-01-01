import type { App, TFile } from 'obsidian';
import type { PlayInfo } from './assembler';
import { playSheets } from './play-sheets';
import { loadPresence, type PlayScene, type PresenceResult } from './presence-query';
import { LINK_KINDS, findRapportMarkers, initialRapports, linkTargets, type FixedLink, type RapportStep } from './relations';
import { nameKey } from './cast';
import { speakerSequenceFromBlocks } from './relation-matrix';

export interface RelationsData {
  title:      string;
  /** Personnages de la pièce, distribution d'abord. */
  characters: string[];
  /** Groupe de chaque personnage, dans l'ordre de `characters`. */
  groups:     (string | null)[];
  scenes:     { title: string; file: string; line: number | null }[];
  links:      FixedLink[];
  /** Rapports dans l'ordre de la pièce, ceux du lever du rideau d'abord. */
  steps:      RapportStep[];
}

export const CURTAIN = 'Au lever du rideau';

/** Rang de la scène d'un repère : la scène du fichier (pièce découpée), ou la dernière ouverte avant lui (fichier seul). */
function sceneIndex(scenes: PlayScene[], file: TFile, line: number): number {
  let index = -1;
  scenes.forEach((s, i) => {
    if (s.file.path !== file.path) return;
    if (s.line === null) { if (index < 0) index = i; return; }
    if (s.line <= line) index = i;
  });
  return index;
}

function sceneSteps(play: PlayInfo, presence: PresenceResult): RapportStep[] {
  const { data, scenes, snapshot } = presence;
  const rows = new Map(data.rows.map(row => [nameKey(row.name), row]));
  const speaks = (name: string, scene: number) =>
    (rows.get(nameKey(name))?.replies[scene] ?? 0) > 0;
  const steps: RapportStep[] = [];
  for (const file of play.files) {
    for (const m of findRapportMarkers(snapshot.read(file))) {
      const scene  = sceneIndex(scenes, file, m.line);
      const absent = scene < 0 ? [] : [m.from, m.to].filter(n => !speaks(n, scene));
      steps.push({ ...m, scene, sceneTitle: scene < 0 ? CURTAIN : data.scenes[scene].title, file: file.path, absent });
    }
  }
  return steps;
}

async function sheetRelations(app: App, play: PlayInfo): Promise<{ links: FixedLink[]; steps: RapportStep[] }> {
  const links: FixedLink[] = [];
  const steps: RapportStep[] = [];
  for (const { character, file, frontmatter } of playSheets(app, play)) {
    for (const kind of Object.keys(LINK_KINDS)) {
      for (const to of linkTargets(frontmatter[kind])) links.push({ from: character, to, kind });
    }
    for (const r of initialRapports(await app.vault.cachedRead(file), character)) {
      steps.push({ ...r, scene: -1, sceneTitle: CURTAIN, file: file.path, line: null, absent: [] });
    }
  }
  return { links, steps };
}

/** Relations de la pièce, à partir de la présence déjà calculée (le tableau de présence, la fiche). */
export async function buildRelations(app: App, play: PlayInfo, presence: PresenceResult, title: string): Promise<RelationsData> {
  const sheets   = await sheetRelations(app, play);
  const inScenes = sceneSteps(play, presence);
  return {
    title,
    characters: presence.data.rows.map(r => r.name),
    groups:     presence.data.rows.map(r => r.group),
    scenes:     presence.scenes.map((s, i) => ({ title: presence.data.scenes[i].title, file: s.file.path, line: s.line })),
    links:      sheets.links,
    steps:      [...sheets.steps, ...inScenes].sort((a, b) => a.scene - b.scene || (a.line ?? -1) - (b.line ?? -1)),
  };
}

export async function loadRelations(app: App, from: TFile): Promise<RelationsData> {
  const presence = await loadPresence(app, from, false);
  return buildRelations(app, presence.snapshot.play, presence, presence.data.title);
}

export interface MatrixData extends RelationsData {
  replies:   Record<string, number[]>;
  sequences: string[][];
}

/** Relations, plus de quoi compter scènes partagées et répliques échangées : la matrice et la carte. */
export async function loadRelationMatrix(app: App, from: TFile): Promise<MatrixData> {
  const presence = await loadPresence(app, from, false);
  return {
    ...await buildRelations(app, presence.snapshot.play, presence, presence.data.title),
    replies:   Object.fromEntries(presence.data.rows.map(r => [r.name, r.replies])),
    sequences: presence.scenes.map((_, i) => speakerSequenceFromBlocks(presence.parsedScenes[i])),
  };
}
