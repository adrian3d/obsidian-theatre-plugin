import { App, FuzzySuggestModal, MarkdownView, TFile, normalizePath } from 'obsidian';
import { ensureFolder, resolvePlayFrom, safeFilename, sideFolderPath, type PlayInfo } from './assembler';
import { yamlScalar } from './new-play';
import { loadPresence } from './presence-query';
import { nameKey, parseCast } from './cast';

export const PRESENCE_BLOCK = '```theatre-personnage\n```';

function sheetTemplate(name: string, description: string): string {
  return [
    '---', `personnage: ${yamlScalar(name)}`, 'âge: ', 'emploi: ', 'relations: []', '---',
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
    '## Relations',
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

async function createSheet(app: App, play: PlayInfo, name: string): Promise<TFile> {
  await ensureFolder(app, sideFolderPath(play, 'Personnages'));
  return app.vault.create(sheetPath(play, name), sheetTemplate(name, castDescription(app, play, name)));
}

/** Ouvre la fiche du personnage, rangée avec la pièce ; la crée au premier accès. */
export async function openCharacterSheet(app: App, file: TFile, name: string): Promise<void> {
  const play   = resolvePlayFrom(app, file);
  const found  = app.vault.getAbstractFileByPath(sheetPath(play, name));
  const target = found instanceof TFile ? found : await createSheet(app, play, name);

  const opened = app.workspace.getLeavesOfType('markdown')
    .find(leaf => leaf.view instanceof MarkdownView && leaf.view.file?.path === target.path);
  if (opened) app.workspace.setActiveLeaf(opened, { focus: true });
  else await app.workspace.getLeaf('tab').openFile(target);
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

/**
 * Une fiche pour chaque personnage de la pièce (distribution et répliques) qui n'en a pas ;
 * les fiches écrites avant le bloc « Dans la pièce » le reçoivent.
 */
export async function completeCharacterSheets(app: App, from: TFile): Promise<{ created: number; completed: number }> {
  const play   = resolvePlayFrom(app, from);
  const anchor = play.castFile ?? play.files[0];
  const names  = (await loadPresence(app, anchor, false)).data.rows.map(r => r.name);
  let created = 0, completed = 0;
  for (const name of names) {
    const sheet = app.vault.getAbstractFileByPath(sheetPath(play, name));
    if (!(sheet instanceof TFile)) {
      await createSheet(app, play, name);
      created++;
      continue;
    }
    const content = await app.vault.read(sheet);
    const next    = withPresenceBlock(content);
    if (next === content) continue;
    await app.vault.modify(sheet, next);
    completed++;
  }
  return { created, completed };
}
