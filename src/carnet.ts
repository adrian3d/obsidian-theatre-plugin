import { TFile, TFolder, normalizePath, type App } from 'obsidian';
import { ensureFolder, playTitle, resolvePlayFrom, safeFilename, sideFolderPath, sortedMdFiles, type PlayInfo } from './assembler';
import { rebuildIndex, type IndexSection } from './index-content';
import { freeNotePath } from './new-play';
import { loadRelations } from './relations-query';
import { relationsPage } from './relations-page';

/** Genre de fiche du carnet : son dossier et les rubriques de son modèle. */
export interface CarnetSheet {
  id:       string;
  label:    string;
  folder:   string;
  sections: string[];
}

export const CARNET_SHEETS: CarnetSheet[] = [
  { id: 'lieu',          label: 'Lieu',          folder: 'Lieux',         sections: ['Description', 'Atmosphère', 'Scènes', 'Décor'] },
  { id: 'accessoire',    label: 'Accessoire',    folder: 'Accessoires',   sections: ['Description', 'Rôle dans la pièce', 'Scènes', 'Pour la régie'] },
  { id: 'theme',         label: 'Thème',         folder: 'Thèmes',        sections: ['Idée', 'Où il apparaît', 'Motifs et images'] },
  { id: 'contexte',      label: 'Contexte',      folder: 'Contexte',      sections: ['Époque et lieu', 'Faits', 'Ce que la pièce en garde'] },
  { id: 'documentation', label: 'Documentation', folder: 'Documentation', sections: ['Source', 'Citations', 'Ce que j’en retiens'] },
  { id: 'mise-en-scene', label: 'Mise en scène', folder: 'Mise en scène', sections: ['Intention', 'Décor', 'Costumes', 'Lumière et son'] },
];

/** Les fiches personnages vivent dans le dossier Personnages, mais se créent depuis la même fenêtre. */
export const CHARACTER_SHEET = 'personnage';

/** Genres proposés par « Nouvelle fiche… » : les personnages d'abord, puis le carnet. */
export const SHEET_CHOICES: { id: string; label: string }[] = [
  { id: CHARACTER_SHEET, label: 'Personnage' },
  ...CARNET_SHEETS.map(({ id, label }) => ({ id, label })),
];

const HOME_NAME = 'Carnet';

export function sheetMarkdown(sheet: CarnetSheet, name: string): string {
  return [
    '---', `carnet: ${sheet.id}`, '---', `# ${name}`, '',
    ...sheet.sections.flatMap(section => [`## ${section}`, '', '']),
  ].join('\n');
}

function homeTemplate(title: string): string {
  return [
    `# ${HOME_NAME} — ${title}`, '',
    'Fiches de travail de la pièce : rien de ce dossier n’est exporté. Voir aussi [[Relations]].', '',
    '## Personnages', '',
    ...CARNET_SHEETS.flatMap(s => [`## ${s.folder}`, '']),
  ].join('\n');
}

function folderAt(app: App, path: string): TFolder | null {
  const folder = app.vault.getAbstractFileByPath(path);
  return folder instanceof TFolder ? folder : null;
}

/**
 * Page d'accueil du carnet : une liste de liens par genre de fiche, plus les fiches personnages.
 * Seuls les liens vers des fiches existantes sont gérés : le texte de l'auteur et ses liens
 * vers des fiches encore à écrire restent en place.
 */
export async function refreshCarnetHome(app: App, play: PlayInfo): Promise<TFile> {
  const carnet = sideFolderPath(play, 'Carnet');
  await ensureFolder(app, carnet);
  const homePath = normalizePath(`${carnet}/${HOME_NAME}.md`);
  const title    = play.root ? await playTitle(app, play.root) : play.files[0].basename;
  const existing = app.vault.getAbstractFileByPath(homePath);
  const home     = existing instanceof TFile ? existing : await app.vault.create(homePath, homeTemplate(title));

  const link = (f: TFile) => {
    const target = app.metadataCache.fileToLinktext(f, homePath, true);
    return target === f.basename ? `[[${target}]]` : `[[${target}|${f.basename}]]`;
  };
  const listOf = (path: string) => {
    const folder = folderAt(app, path);
    return folder ? sortedMdFiles(folder).filter(f => f.path !== homePath).map(link) : [];
  };
  const characters = sideFolderPath(play, 'Personnages');
  const sections: IndexSection[] = [
    { heading: 'Personnages', links: listOf(characters) },
    ...CARNET_SHEETS.map(s => ({ heading: s.folder, links: listOf(`${carnet}/${s.folder}`) })),
  ];
  const isManaged = (linkpath: string) => {
    const dest = app.metadataCache.getFirstLinkpathDest(linkpath, homePath);
    return !!dest && dest.path !== homePath && (dest.path.startsWith(`${carnet}/`) || dest.path.startsWith(`${characters}/`));
  };

  const current = await app.vault.read(home);
  const next    = rebuildIndex(current, sections, isManaged);
  if (next.trimEnd() !== current.trimEnd()) await app.vault.modify(home, next);
  return home;
}

export async function createCarnetSheet(app: App, from: TFile, sheet: CarnetSheet, name: string): Promise<TFile> {
  const play   = resolvePlayFrom(app, from);
  const folder = normalizePath(`${sideFolderPath(play, 'Carnet')}/${sheet.folder}`);
  await ensureFolder(app, folder);
  const file = await app.vault.create(freeNotePath(app, folder, name), sheetMarkdown(sheet, name));
  await refreshCarnetHome(app, play);
  return file;
}

/** Page « Relations » du carnet, réécrite d'après les fiches et les repères des scènes. */
export async function syncRelationsPage(app: App, from: TFile): Promise<TFile> {
  const play = resolvePlayFrom(app, from);
  const carnet = sideFolderPath(play, 'Carnet');
  await ensureFolder(app, carnet);
  const path = normalizePath(`${carnet}/Relations.md`);
  const sheets = sideFolderPath(play, 'Personnages');
  const linkTo = (target: string, label?: string) => {
    const file = app.vault.getAbstractFileByPath(target);
    const text = file instanceof TFile ? app.metadataCache.fileToLinktext(file, path, true) : target.split('/').pop()!.replace(/\.md$/, '');
    return label && label !== text ? `[[${text}|${label}]]` : `[[${text}]]`;
  };
  const content = relationsPage(
    await loadRelations(app, from),
    (scene, label) => linkTo(scene, label),
    name => linkTo(normalizePath(`${sheets}/${safeFilename(name)}.md`)),
  );
  const existing = app.vault.getAbstractFileByPath(path);
  if (!(existing instanceof TFile)) return app.vault.create(path, content);
  if ((await app.vault.read(existing)) !== content) await app.vault.modify(existing, content);
  return existing;
}

/** Ouvre la page du carnet de la pièce, créée au premier accès, listes de fiches et relations à jour. */
export async function openCarnet(app: App, from: TFile): Promise<void> {
  const home = await refreshCarnetHome(app, resolvePlayFrom(app, from));
  await syncRelationsPage(app, from);
  await app.workspace.getLeaf().openFile(home);
}

const BASE_COLUMNS = ['file.name', 'personnage', 'âge', 'emploi', 'groupe', 'parents', 'enfants', 'conjoint', 'fratrie', 'relations'];

/** Vue Bases des fiches personnages : un tableau modifiable sur place, et des cartes. */
export function sheetsBase(sheetsFolder: string): string {
  return [
    'filters:',
    '  and:',
    `    - file.inFolder(${JSON.stringify(sheetsFolder)})`,
    'properties:',
    '  file.name:',
    '    displayName: Fiche',
    '  âge:',
    '    displayName: Âge',
    'views:',
    '  - type: table',
    '    name: Tableau',
    '    groupBy:',
    '      property: groupe',
    '      direction: ASC',
    '    order:',
    ...BASE_COLUMNS.map(c => `      - ${c}`),
    '  - type: cards',
    '    name: Cartes',
    '    order:',
    '      - file.name',
    '      - emploi',
    '      - groupe',
    '',
  ].join('\n');
}

const SHEETS_BASE = 'Fiches personnages.base';
/** Nom donné à la base avant que « distribution » soit réservé à `personnages:` : une base déjà créée reste celle qu'on ouvre. */
const FORMER_SHEETS_BASE = 'Distribution.base';

/** Ouvre le tableau des fiches dans Bases ; le fichier n'est créé qu'une fois, l'auteur peut ensuite le modifier. */
export async function openSheetsBase(app: App, from: TFile): Promise<void> {
  const play   = resolvePlayFrom(app, from);
  const carnet = sideFolderPath(play, 'Carnet');
  await ensureFolder(app, carnet);
  const existing = [SHEETS_BASE, FORMER_SHEETS_BASE]
    .map(name => app.vault.getAbstractFileByPath(normalizePath(`${carnet}/${name}`)))
    .find(file => file instanceof TFile);
  const base = existing instanceof TFile
    ? existing
    : await app.vault.create(normalizePath(`${carnet}/${SHEETS_BASE}`), sheetsBase(sideFolderPath(play, 'Personnages')));
  await app.workspace.getLeaf().openFile(base);
}

export async function openRelationsPage(app: App, from: TFile): Promise<void> {
  await app.workspace.getLeaf().openFile(await syncRelationsPage(app, from));
}
