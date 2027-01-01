import type { App, TFile } from 'obsidian';
import { sidePlay } from './assembler';
import { nameKey } from './cast';
import { loadPresence, type PlayScene, type PresenceData } from './presence-query';
import { buildRelations } from './relations-query';
import { buildCoherence } from './coherence-query';
import type { Issue } from './coherence';
import { characterLinks, timelineOf, type RapportStep } from './relations';
import { formatDuration } from './stats';

export interface CharacterScene {
  /** Rang de la scène dans la pièce, pour l'ouvrir. */
  index:   number;
  title:   string;
  replies: number;
  words:   number;
}

export interface CharacterSummary {
  name:       string;
  replies:    number;
  words:      number;
  duration:   string;
  /** Scènes où il parle, sur `sceneCount`. */
  present:    number;
  sceneCount: number;
  scenes:     CharacterScene[];
  first:      string | null;
  last:       string | null;
  /** Personnages qui parlent dans les mêmes scènes, du plus fréquent au moins fréquent. */
  partners:   { name: string; scenes: number }[];
  message?:   string;
}

export function summarizeCharacter(data: PresenceData, name: string, wordsPerMinute: number): CharacterSummary {
  const row      = data.rows.find(r => nameKey(r.name) === nameKey(name));
  const display  = row?.name ?? name;
  const speaking = (r: { replies: number[] }, i: number) => r.replies[i] > 0;
  const scenes   = row
    ? data.scenes.flatMap((s, i) => (speaking(row, i) ? [{ index: i, title: s.title, replies: row.replies[i], words: row.words[i] }] : []))
    : [];
  const words    = scenes.reduce((n, s) => n + s.words, 0);
  const partners = row
    ? data.rows
      .filter(r => r !== row)
      .map(r => ({ name: r.name, scenes: scenes.filter(s => speaking(r, s.index)).length }))
      .filter(p => p.scenes > 0)
      .sort((a, b) => b.scenes - a.scenes)
    : [];
  return {
    name:       display,
    replies:    scenes.reduce((n, s) => n + s.replies, 0),
    words,
    duration:   formatDuration(words, wordsPerMinute),
    present:    scenes.length,
    sceneCount: data.scenes.length,
    scenes,
    first:      scenes[0]?.title ?? null,
    last:       scenes[scenes.length - 1]?.title ?? null,
    partners,
    ...(scenes.length === 0 ? { message: `${display} ne parle dans aucune scène de la pièce.` } : {}),
  };
}

export interface CharacterPresence {
  summary:  CharacterSummary | null;
  /** Liens fixes, rangés par propriété (parents, conjoint…). */
  links:    { kind: string; label: string; names: string[] }[];
  /** Rapports au fil de la pièce, partenaire par partenaire. */
  timeline: { partner: string; steps: RapportStep[] }[];
  /** Signalements de cohérence qui le concernent. */
  issues:   Issue[];
  /** Scènes de la pièce, pour ouvrir celle où il parle. */
  scenes:   PlayScene[];
  /** Préfixe des chemins de la pièce découpée, pour suivre ses modifications. */
  scope:    string;
  message?: string;
}

/** Le personnage de la fiche : `name` s'il est donné, sinon la propriété `personnage`, sinon le nom du fichier. */
function sheetCharacter(app: App, sheet: TFile, name: string): string {
  if (name.trim()) return name.trim();
  const declared = app.metadataCache.getFileCache(sheet)?.frontmatter?.personnage;
  return typeof declared === 'string' && declared.trim() ? declared.trim() : sheet.basename;
}

export async function loadCharacterPresence(app: App, sheet: TFile, name: string, wordsPerMinute: number): Promise<CharacterPresence> {
  const play = sidePlay(app, sheet);
  const anchor = play && (play.castFile ?? play.files[0]);
  if (!anchor) return { summary: null, links: [], timeline: [], issues: [], scenes: [], scope: '', message: 'Cette fiche n’est rangée avec aucune pièce.' };

  const presence  = await loadPresence(app, anchor, false);
  const summary   = summarizeCharacter(presence.data, sheetCharacter(app, sheet, name), wordsPerMinute);
  const relations = await buildRelations(app, presence.snapshot.play, presence, '');
  return {
    summary,
    links:    characterLinks(relations.links, summary.name),
    timeline: timelineOf(relations.steps, summary.name),
    issues:   buildCoherence(app, presence.snapshot.play, presence, relations).filter(i => i.characters.some(c => nameKey(c) === nameKey(summary.name))),
    scenes:   presence.scenes,
    scope:    presence.scope,
  };
}
