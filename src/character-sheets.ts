import { App, FuzzySuggestModal, TAbstractFile, TFile, TFolder, normalizePath } from 'obsidian';
import { ensureFolder, resolvePlayFrom, safeFilename, sideFolderPath, type PlayInfo } from './assembler';
import { yamlScalar } from './new-play';
import { loadPresence } from './presence-query';
import { nameKey, parseCast } from './cast';
import { addToCast } from './cast-file';
import { openAt } from './ui/open-at';

export const PRESENCE_BLOCK = '```theatre-personnage\n```';

function sheetTemplate(name: string, description: string): string {
  return [
    '---', `personnage: ${yamlScalar(name)}`, 'âge: ', 'emploi: ', 'groupe: ', 'relations: []', '---',
    `# ${name}`,
    '',
    ...(description ? [`> ${description}`, ''] : []),
    '## Portrait',
    '',
    '',
    '## Dans la pièce',
    '',
    PRESENCE_BLOCK,
    '',
    '## Rapports',
    '',
  ].join('\n');
}

/** Ajoute le bloc « Dans la pièce » à une fiche écrite avant lui, sans toucher au reste. */
export function withPresenceBlock(content: string): string {
  if (content.includes('```theatre-personnage')) return content;
  const heading = content.match(/^## Dans la pièce[ \t]*$/m);
  if (heading?.index !== undefined) {
    const at = heading.index + heading[0].length;
    return `${content.slice(0, at)}\n\n${PRESENCE_BLOCK}${content.slice(at)}`;
  }
  return `${content.trimEnd()}\n\n## Dans la pièce\n\n${PRESENCE_BLOCK}\n`;
}

function sheetPath(play: PlayInfo, name: string): string {
  return normalizePath(`${sideFolderPath(play, 'Personnages')}/${safeFilename(name)}.md`);
}

function castDescription(app: App, play: PlayInfo, name: string): string {
  const declared = play.castFile && app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages;
  return parseCast(declared).find(m => nameKey(m.name) === nameKey(name))?.description ?? '';
}

/** La fiche du personnage, créée si elle n'existe pas encore. */
export async function ensureCharacterSheet(app: App, play: PlayInfo, name: string): Promise<TFile> {
  const existing = app.vault.getAbstractFileByPath(sheetPath(play, name));
  return existing instanceof TFile ? existing : createSheet(app, play, name);
}

/** Un personnage qui a sa fiche est de la pièce : il entre dans la distribution s'il n'y était pas. */
async function createSheet(app: App, play: PlayInfo, name: string): Promise<TFile> {
  await ensureFolder(app, sideFolderPath(play, 'Personnages'));
  const sheet = await app.vault.create(sheetPath(play, name), sheetTemplate(name, castDescription(app, play, name)));
  await addToCast(app, play, name);
  return sheet;
}

/** Ouvre la fiche du personnage, rangée avec la pièce ; la crée au premier accès. */
export async function openCharacterSheet(app: App, file: TFile, name: string): Promise<void> {
  const play   = resolvePlayFrom(app, file);
  const found  = app.vault.getAbstractFileByPath(sheetPath(play, name));
  const target = found instanceof TFile ? found : await createSheet(app, play, name);

  await openAt(app, target);
}

export class CharacterPickerModal extends FuzzySuggestModal<string> {
  constructor(app: App, private names: string[], private onChoose: (name: string) => void) {
    super(app);
    this.setPlaceholder('Fiche du personnage…');
  }

  getItems(): string[] {
    return this.names;
  }

  getItemText(name: string): string {
    return name;
  }

  onChooseItem(name: string): void {
    this.onChoose(name);
  }
}

export interface SheetPlan {
  /** Personnages de la pièce (distribution et répliques) sans fiche, dans l'ordre de la présence. */
  missing:  { name: string; replies: number }[];
  /** Fiches écrites avant le bloc « Dans la pièce ». */
  outdated: TFile[];
}

export async function sheetPlan(app: App, from: TFile): Promise<SheetPlan> {
  const play   = resolvePlayFrom(app, from);
  const anchor = play.castFile ?? play.files[0];
  const rows   = (await loadPresence(app, anchor, false)).data.rows;
  const plan: SheetPlan = { missing: [], outdated: [] };
  for (const row of rows) {
    const sheet = app.vault.getAbstractFileByPath(sheetPath(play, row.name));
    if (!(sheet instanceof TFile)) {
      plan.missing.push({ name: row.name, replies: row.total });
      continue;
    }
    const content = await app.vault.read(sheet);
    if (withPresenceBlock(content) !== content) plan.outdated.push(sheet);
  }
  return plan;
}

/** Crée les fiches des personnages choisis ; les anciennes fiches reçoivent le bloc « Dans la pièce ». */
export async function completeCharacterSheets(app: App, from: TFile, names: string[], outdated: TFile[]): Promise<{ created: number; completed: number }> {
  const play = resolvePlayFrom(app, from);
  let created = 0, completed = 0;
  for (const name of names) {
    if (app.vault.getAbstractFileByPath(sheetPath(play, name)) instanceof TFile) continue;
    await createSheet(app, play, name);
    created++;
  }
  for (const sheet of outdated) {
    const content = await app.vault.read(sheet);
    const next    = withPresenceBlock(content);
    if (next === content) continue;
    await app.vault.modify(sheet, next);
    completed++;
  }
  return { created, completed };
}

/** `renamed` : la fiche porte le nouveau nom ; `merged` : versée dans la fiche existante du nouveau nom. */
export type SheetRename = 'renamed' | 'merged' | null;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Notes Markdown d'un dossier et de ses sous-dossiers. */
function notesIn(folder: TAbstractFile | null): TFile[] {
  if (folder instanceof TFile) return folder.extension === 'md' ? [folder] : [];
  if (!(folder instanceof TFolder)) return [];
  return folder.children.flatMap(notesIn);
}

/** `[[ANCIEN]]`, `[[ANCIEN|…]]` et `[[ANCIEN#…]]` deviennent des liens vers la fiche renommée. */
async function relinkSheet(app: App, play: PlayInfo, fromBase: string, toBase: string): Promise<void> {
  const link = new RegExp(`\\[\\[${escapeRegExp(fromBase)}(?=[\\]|#])`, 'g');
  const notes = [sideFolderPath(play, 'Personnages'), sideFolderPath(play, 'Carnet')]
    .flatMap(path => notesIn(app.vault.getAbstractFileByPath(path)));
  for (const note of notes) {
    const content = await app.vault.read(note);
    const next    = content.replace(link, `[[${toBase}`);
    if (next !== content) await app.vault.modify(note, next);
  }
}

/** Le texte propre de la fiche : sans son frontmatter ni son titre. */
function sheetBody(content: string, name: string): string {
  const body = content.replace(/^---\n[\s\S]*?\n---\n?/, '');
  return body.replace(new RegExp(`^#\\s+${escapeRegExp(name)}\\s*\\n`), '').trim();
}

/**
 * La fiche suit le personnage renommé : nom de fichier, titre, propriété `personnage`, liens des autres
 * fiches et du carnet. Si le nouveau nom a déjà sa fiche (fusion de deux personnages), l'ancienne y est versée
 * puis mise à la corbeille du coffre : rien n'est perdu.
 */
export async function renameCharacterSheet(app: App, play: PlayInfo, from: string, to: string): Promise<SheetRename> {
  const old = app.vault.getAbstractFileByPath(sheetPath(play, from));
  if (!(old instanceof TFile)) return null;
  const targetPath = sheetPath(play, to);
  const target     = app.vault.getAbstractFileByPath(targetPath);
  const fromBase   = safeFilename(from);
  const toBase     = safeFilename(to);

  if (target instanceof TFile && target !== old) {
    const body = sheetBody(await app.vault.read(old), from);
    if (body) await app.vault.process(target, c => `${c.trimEnd()}\n\n## Repris de la fiche ${from}\n\n${body}\n`);
    await app.vault.trash(old, false);
    await relinkSheet(app, play, fromBase, toBase);
    return 'merged';
  }

  if (app.metadataCache.getFileCache(old)?.frontmatter?.personnage === from) {
    await app.fileManager.processFrontMatter(old, fm => { fm.personnage = to; });
  }
  await app.vault.process(old, c => c.replace(new RegExp(`^#[ \\t]+${escapeRegExp(from)}[ \\t]*$`, 'm'), `# ${to}`));
  await relinkSheet(app, play, fromBase, toBase);
  await app.vault.rename(old, targetPath);
  return 'renamed';
}
