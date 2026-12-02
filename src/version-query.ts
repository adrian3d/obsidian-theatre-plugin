import { TFile, type App } from 'obsidian';
import { diffLines, toBlocks, type DiffBlock } from './diff';
import { currentPlayText, formatVersionDate, versionText } from './versions';

export interface VersionDiffData {
  message?: string;
  label:    string;
  date:     string;
  added:    number;
  removed:  number;
  blocks:   DiffBlock[];
}

export async function loadVersionDiff(app: App, filePath: string, versionPath: string): Promise<VersionDiffData> {
  const file    = app.vault.getAbstractFileByPath(filePath);
  const version = app.vault.getAbstractFileByPath(versionPath);
  if (!(file instanceof TFile) || !(version instanceof TFile)) {
    return { message: 'Pièce ou version introuvable.', label: '', date: '', added: 0, removed: 0, blocks: [] };
  }
  const fm = app.metadataCache.getFileCache(version)?.frontmatter;

  const before = (await versionText(app, version)).split('\n');
  const after  = (await currentPlayText(app, file)).text.split('\n');
  const lines  = diffLines(before, after);
  return {
    label:   typeof fm?.version === 'string' ? fm.version : version.basename,
    date:    typeof fm?.date === 'string' ? formatVersionDate(fm.date) : '',
    added:   lines.filter(l => l.type === 'add').length,
    removed: lines.filter(l => l.type === 'del').length,
    blocks:  toBlocks(lines),
  };
}
