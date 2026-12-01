import { App, FuzzySuggestModal, TFile, TFolder, normalizePath } from 'obsidian';
import { assemblePlay, editorContent, ensureFolder, playTitle, resolvePlay, safeFilename, sideFolderPath } from './assembler';
import { saveOpenViews } from './play-ops';
import { splitFrontmatter } from './parser';

export interface PlayVersion {
  file: TFile;
  label: string;
  date: string;
}

/** Texte de toute la pièce tel qu'il est maintenant (assemblé si elle est découpée), sans frontmatter. */
export async function currentPlayText(app: App, file: TFile): Promise<{ title: string; text: string }> {
  const play = resolvePlay(app, file);
  if (play.root) {
    await saveOpenViews(app, play.files);
    return { title: await playTitle(app, play.root), text: await assemblePlay(app, play.root) };
  }
  const raw = editorContent(app, file) ?? await app.vault.read(file);
  return { title: file.basename, text: splitFrontmatter(raw).body.trim() };
}

const stamp = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}h${p(d.getMinutes())}`;
};

export async function saveVersion(app: App, file: TFile, label: string): Promise<TFile> {
  const folder = sideFolderPath(resolvePlay(app, file), 'Versions');
  await ensureFolder(app, folder);
  const now  = new Date();
  const base = normalizePath(`${folder}/${safeFilename(`${stamp(now)} - ${label}`)}`);
  let path   = `${base}.md`;
  for (let i = 2; app.vault.getAbstractFileByPath(path); i++) path = `${base} (${i}).md`;

  const { text } = await currentPlayText(app, file);
  return app.vault.create(path, `---\nversion: ${JSON.stringify(label)}\ndate: ${now.toISOString()}\n---\n\n${text}\n`);
}

export function listVersions(app: App, file: TFile): PlayVersion[] {
  const folder = app.vault.getAbstractFileByPath(sideFolderPath(resolvePlay(app, file), 'Versions'));
  if (!(folder instanceof TFolder)) return [];
  return folder.children
    .filter((c): c is TFile => c instanceof TFile && c.extension === 'md')
    .map(f => {
      const fm = app.metadataCache.getFileCache(f)?.frontmatter;
      return {
        file:  f,
        label: typeof fm?.version === 'string' ? fm.version : f.basename,
        date:  typeof fm?.date === 'string' ? fm.date : '',
      };
    })
    .sort((a, b) => b.file.basename.localeCompare(a.file.basename));
}

export async function versionText(app: App, version: TFile): Promise<string> {
  return splitFrontmatter(await app.vault.read(version)).body.trim();
}

export function formatVersionDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
}

export class VersionPickerModal extends FuzzySuggestModal<PlayVersion> {
  constructor(app: App, private versions: PlayVersion[], private onChoose: (v: PlayVersion) => void) {
    super(app);
    this.setPlaceholder('Comparer avec la version…');
  }

  getItems(): PlayVersion[] {
    return this.versions;
  }

  getItemText(v: PlayVersion): string {
    const date = formatVersionDate(v.date);
    return date ? `${v.label} — ${date}` : v.label;
  }

  onChooseItem(v: PlayVersion): void {
    this.onChoose(v);
  }
}
