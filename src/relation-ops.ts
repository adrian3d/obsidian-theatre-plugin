import type { App, TFile } from 'obsidian';
import { resolvePlayFrom, safeFilename } from './assembler';
import { ensureCharacterSheet } from './character-sheets';
import { linkTargets } from './relations';
import { nameKey } from './cast';

/** « A est … de B » : la propriété de la fiche de A, et celle de la fiche de B, qui se répondent. */
export interface LinkChoice {
  label: string;
  own:   string;
  other: string;
}

export const LINK_CHOICES: LinkChoice[] = [
  { label: 'enfant de',        own: 'parents',   other: 'enfants' },
  { label: 'parent de',        own: 'enfants',   other: 'parents' },
  { label: 'conjoint de',      own: 'conjoint',  other: 'conjoint' },
  { label: 'frère ou sœur de', own: 'fratrie',   other: 'fratrie' },
  { label: 'lié à',            own: 'relations', other: 'relations' },
];

function withLink(value: unknown, name: string): string[] {
  const current = (Array.isArray(value) ? value : value ? [value] : []).filter((v): v is string => typeof v === 'string');
  if (linkTargets(current).some(t => nameKey(t) === nameKey(safeFilename(name)))) return current;
  return [...current, `[[${safeFilename(name)}]]`];
}

/** Lien fixe écrit dans les deux fiches à la fois, créées s'il le faut : la relation est réciproque d'office. */
export async function addFixedLink(app: App, from: TFile, a: string, choice: LinkChoice, b: string): Promise<void> {
  const play  = resolvePlayFrom(app, from);
  const sheetA = await ensureCharacterSheet(app, play, a);
  const sheetB = await ensureCharacterSheet(app, play, b);
  await app.fileManager.processFrontMatter(sheetA, fm => { fm[choice.own] = withLink(fm[choice.own], b); });
  await app.fileManager.processFrontMatter(sheetB, fm => { fm[choice.other] = withLink(fm[choice.other], a); });
}

/** Écrit un seul côté d'un lien : `link.to` dans la propriété `link.kind` de la fiche de `link.from`, créée s'il le faut. */
export async function writeLink(app: App, from: TFile, link: { from: string; kind: string; to: string }): Promise<void> {
  const sheet = await ensureCharacterSheet(app, resolvePlayFrom(app, from), link.from);
  await app.fileManager.processFrontMatter(sheet, fm => { fm[link.kind] = withLink(fm[link.kind], link.to); });
}
