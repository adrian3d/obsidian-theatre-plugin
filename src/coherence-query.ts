import type { App, TFile } from 'obsidian';
import { playTitle, resolvePlayFrom, type PlayInfo } from './assembler';
import { nameKey, parseCast } from './cast';
import { checkCoherence, stageMentions, type CoherenceInput, type Issue } from './coherence';
import type { FixedLink } from './relations';
import { playSheets } from './play-sheets';
import { loadPresence, type PresenceResult } from './presence-query';
import { buildRelations, type RelationsData } from './relations-query';

export interface CoherenceData {
  title:    string;
  issues:   Issue[];
  message?: string;
}

function ageOf(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number.parseInt(value, 10) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Ce que les vérifications lisent de la pièce, à partir de la présence et des relations déjà calculées. */
function coherenceInput(app: App, play: PlayInfo, presence: PresenceResult, relations: RelationsData): CoherenceInput {
  const declared = play.castFile && app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages;
  const cast     = parseCast(declared).map(m => m.name);
  const sheets   = playSheets(app, play);
  const ages: Record<string, number> = {};
  for (const s of sheets) {
    const age = ageOf(s.frontmatter['âge']);
    if (age !== null) ages[nameKey(s.character)] = age;
  }
  return {
    characters: presence.data.rows.map(r => r.name),
    cast,
    scenes:     presence.scenes.map((s, i) => ({ title: presence.data.scenes[i].title, act: s.act })),
    replies:    Object.fromEntries(presence.data.rows.map(r => [r.name, r.replies])),
    links:      relations.links,
    steps:      relations.steps,
    ages,
    sheets:     Object.fromEntries(sheets.map(s => [nameKey(s.character), s.file.path])),
    mentioned:  stageMentions(presence.scenes.map(s => s.content), [...presence.data.rows.map(r => r.name), ...cast]),
  };
}

/** Les signalements de la pièce (la vue, la fiche). */
export function buildCoherence(app: App, play: PlayInfo, presence: PresenceResult, relations: RelationsData): Issue[] {
  return checkCoherence(coherenceInput(app, play, presence, relations));
}

/** Les incohérences de parenté qu'ajouteraient ces liens, avant de les écrire. */
export async function newKinshipErrors(app: App, from: TFile, added: FixedLink[]): Promise<Issue[]> {
  const play      = resolvePlayFrom(app, from);
  const anchor    = play.castFile ?? play.files[0];
  if (!anchor) return [];
  const presence  = await loadPresence(app, anchor, false);
  const relations = await buildRelations(app, presence.snapshot.play, presence, '');
  const input     = coherenceInput(app, presence.snapshot.play, presence, relations);
  const before    = new Set(checkCoherence(input).map(i => i.message));
  return checkCoherence({ ...input, links: [...input.links, ...added] })
    .filter(i => i.domain === 'kinship' && i.severity === 'error' && !before.has(i.message));
}

export async function loadCoherence(app: App, from: TFile): Promise<CoherenceData> {
  const play   = resolvePlayFrom(app, from);
  const anchor = play.castFile ?? play.files[0];
  if (!anchor) return { title: '', issues: [], message: 'Aucune pièce trouvée.' };
  const title     = play.root ? await playTitle(app, play.root) : anchor.basename;
  const presence  = await loadPresence(app, anchor, false);
  const relations = await buildRelations(app, presence.snapshot.play, presence, title);
  return { title, issues: buildCoherence(app, presence.snapshot.play, presence, relations) };
}
