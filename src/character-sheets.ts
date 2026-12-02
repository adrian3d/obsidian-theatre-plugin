import { App, FuzzySuggestModal, MarkdownView, TFile, normalizePath } from 'obsidian';
import { ensureFolder, resolvePlayFrom, safeFilename, sideFolderPath } from './assembler';
import { nameKey, parseCast } from './cast';

function sheetTemplate(name: string, description: string): string {
  return [
    `# ${name}`,
    '',
    ...(description ? [`> ${description}`, ''] : []),
    '## Portrait',
    '',
    '',
    '## Dans la pièce',
    '',
    '',
    '## Relations',
    '',
  ].join('\n');
}

/** Ouvre la fiche du personnage, rangée avec la pièce ; la crée au premier accès. */
export async function openCharacterSheet(app: App, file: TFile, name: string): Promise<void> {
  const play   = resolvePlayFrom(app, file);
  const folder = sideFolderPath(play, 'Personnages');
  const path   = normalizePath(`${folder}/${safeFilename(name)}.md`);

  let sheet = app.vault.getAbstractFileByPath(path);
  if (!(sheet instanceof TFile)) {
    const declared    = play.castFile && app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages;
    const description = parseCast(declared).find(m => nameKey(m.name) === nameKey(name))?.description ?? '';
    await ensureFolder(app, folder);
    sheet = await app.vault.create(path, sheetTemplate(name, description));
  }

  const target = sheet as TFile;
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
