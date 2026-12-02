import { TFile, TFolder, type App } from 'obsidian';
import { editorContent, resolvePlay, sideFolderPath, sortedMdFiles, type PlayInfo } from './assembler';
import { nameKey, parseCast } from './cast';
import { repliesIn, type CardInput, type SheetInfo } from './character-card';
import { loadPresence } from './presence-query';
import { buildRelations } from './relations-query';

export interface PanelContext extends CardInput {
  /** Fichiers de la pièce, dans l'ordre : le rang d'une position. */
  files:  string[];
  /** Préfixe des chemins de la pièce découpée, '' pour un fichier seul. */
  scope:  string;
  sheetFolder: string;
}

const SHEET_PROPERTIES: [string, string][] = [['âge', 'Âge'], ['emploi', 'Emploi'], ['groupe', 'Groupe']];

function propertyText(value: unknown): string {
  if (Array.isArray(value)) return value.map(propertyText).filter(Boolean).join(', ');
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

function sheetsOf(app: App, play: PlayInfo): Record<string, SheetInfo> {
  const folder = app.vault.getAbstractFileByPath(sideFolderPath(play, 'Personnages'));
  const sheets: Record<string, SheetInfo> = {};
  if (!(folder instanceof TFolder)) return sheets;
  for (const sheet of sortedMdFiles(folder)) {
    const fm        = app.metadataCache.getFileCache(sheet)?.frontmatter;
    const character = typeof fm?.personnage === 'string' && fm.personnage.trim() ? fm.personnage.trim() : sheet.basename;
    const properties = SHEET_PROPERTIES.flatMap(([key, label]) => {
      const value = propertyText(fm?.[key]);
      return value ? [{ label, value }] : [];
    });
    sheets[nameKey(character)] = { path: sheet.path, properties };
  }
  return sheets;
}

/** Tout ce que le panneau « Personnage » sait de la pièce du fichier ; le curseur fait le reste. */
export async function loadPanelContext(app: App, file: TFile, colors: boolean): Promise<PanelContext> {
  const play      = resolvePlay(app, file);
  const presence  = await loadPresence(app, file, colors);
  const relations = await buildRelations(app, play, presence, '');
  const files     = play.files.map(f => f.path);
  const declared  = play.castFile && app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages;

  const replies: PanelContext['replies'] = [];
  for (const [order, f] of play.files.entries()) {
    const text = editorContent(app, f) ?? await app.vault.cachedRead(f);
    for (const r of repliesIn(text)) replies.push({ ...r, order });
  }

  return {
    rows:    presence.data.rows,
    cast:    parseCast(declared),
    links:   relations.links,
    steps:   relations.steps,
    sheets:  sheetsOf(app, play),
    scenes:  presence.scenes.map((s, i) => ({ title: presence.data.scenes[i].title, order: files.indexOf(s.file.path), line: s.line })),
    replies,
    files,
    scope:   presence.scope,
    sheetFolder: `${sideFolderPath(play, 'Personnages')}/`,
  };
}
