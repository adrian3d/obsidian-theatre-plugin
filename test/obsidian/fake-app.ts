import { TAbstractFile, TFile, TFolder } from './files';
import { parseYaml, stringifyYaml } from './yaml';

type Listener = (...args: unknown[]) => void;

class Events {
  private listeners = new Map<string, Listener[]>();
  on(name: string, cb: Listener): { name: string; cb: Listener } {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), cb]);
    return { name, cb };
  }
  offref(ref: { name: string; cb: Listener }): void {
    this.listeners.set(ref.name, (this.listeners.get(ref.name) ?? []).filter(l => l !== ref.cb));
  }
  trigger(name: string, ...args: unknown[]): void {
    (this.listeners.get(name) ?? []).forEach(l => l(...args));
  }
}

const FRONTMATTER = /^---\n([\s\S]*?)\n---(?:\n|$)/;

/** Coffre en mémoire : chemins, contenus et arborescence tenus à jour ensemble. */
export class FakeVault extends Events {
  private files = new Map<string, TAbstractFile>();
  private contents = new Map<string, string>();
  private clock = 1;
  adapter = { basePath: '/coffre' };
  config: Record<string, unknown> = { alwaysUpdateLinks: false };

  getConfig(key: string): unknown { return this.config[key]; }

  constructor() {
    super();
    this.files.set('/', new TFolder('/'));
  }

  getRoot(): TFolder { return this.files.get('/') as TFolder; }

  getAbstractFileByPath(path: string): TAbstractFile | null {
    return this.files.get(path === '' ? '/' : path) ?? null;
  }

  getAllFolders(includeRoot = false): TFolder[] {
    return [...this.files.values()].filter((f): f is TFolder => f instanceof TFolder && (includeRoot || !f.isRoot()));
  }

  getMarkdownFiles(): TFile[] {
    return [...this.files.values()].filter((f): f is TFile => f instanceof TFile && f.extension === 'md');
  }

  getFiles(): TFile[] {
    return [...this.files.values()].filter((f): f is TFile => f instanceof TFile);
  }

  async read(file: TFile): Promise<string> { return this.text(file.path); }
  async cachedRead(file: TFile): Promise<string> { return this.text(file.path); }

  text(path: string): string {
    const content = this.contents.get(path);
    if (content === undefined) throw new Error(`fichier absent : ${path}`);
    return content;
  }

  async create(path: string, data: string): Promise<TFile> {
    if (this.files.has(path)) throw new Error('File already exists.');
    return this.put(path, data);
  }

  async createFolder(path: string): Promise<TFolder> {
    if (this.files.has(path)) throw new Error('Folder already exists.');
    return this.folder(path);
  }

  async modify(file: TFile, data: string): Promise<void> {
    this.contents.set(file.path, data);
    file.stat = { ...file.stat, mtime: this.clock++, size: data.length };
    this.trigger('modify', file);
  }

  async process(file: TFile, fn: (data: string) => string): Promise<string> {
    const next = fn(this.text(file.path));
    await this.modify(file, next);
    return next;
  }

  async rename(file: TAbstractFile, newPath: string): Promise<void> {
    if (this.files.has(newPath)) throw new Error('Destination file already exists!');
    const oldPath = file.path;
    const moved = [...this.files.keys()].filter(p => p === oldPath || p.startsWith(oldPath + '/'));
    this.detach(file);
    for (const p of moved) {
      const f = this.files.get(p)!;
      const target = newPath + p.slice(oldPath.length);
      this.files.delete(p);
      const content = this.contents.get(p);
      this.contents.delete(p);
      f.path = target;
      f.name = target.split('/').pop()!;
      if (f instanceof TFile) {
        const dot = f.name.lastIndexOf('.');
        f.basename = dot > 0 ? f.name.slice(0, dot) : f.name;
      }
      this.files.set(target, f);
      if (content !== undefined) this.contents.set(target, content);
    }
    this.attach(file);
    this.trigger('rename', file, oldPath);
  }

  async delete(file: TAbstractFile): Promise<void> {
    for (const p of [...this.files.keys()].filter(p => p === file.path || p.startsWith(file.path + '/'))) {
      this.files.delete(p);
      this.contents.delete(p);
    }
    this.detach(file);
    this.trigger('delete', file);
  }

  async trash(file: TAbstractFile, _system: boolean): Promise<void> {
    await this.delete(file);
  }

  /** Raccourci de test : crée le fichier et ses dossiers parents. */
  put(path: string, data: string): TFile {
    const existing = this.files.get(path);
    if (existing instanceof TFile) { this.contents.set(path, data); return existing; }
    const file = new TFile(path);
    file.stat = { ctime: this.clock, mtime: this.clock++, size: data.length };
    this.files.set(path, file);
    this.contents.set(path, data);
    this.attach(file);
    this.trigger('create', file);
    return file;
  }

  private folder(path: string): TFolder {
    const existing = this.files.get(path);
    if (existing instanceof TFolder) return existing;
    const folder = new TFolder(path);
    this.files.set(path, folder);
    this.attach(folder);
    return folder;
  }

  private attach(file: TAbstractFile): void {
    const slash = file.path.lastIndexOf('/');
    const parent = slash < 0 ? this.getRoot() : this.folder(file.path.slice(0, slash));
    file.parent = parent;
    parent.children.push(file);
  }

  private detach(file: TAbstractFile): void {
    if (file.parent) file.parent.children = file.parent.children.filter(c => c !== file);
  }
}

export interface FakeCache {
  frontmatter?: Record<string, unknown>;
  headings?: { level: number; heading: string; position: { start: { line: number } } }[];
}

export class FakeMetadataCache extends Events {
  constructor(private vault: FakeVault) { super(); }

  getFileCache(file: TFile): FakeCache | null {
    let text: string;
    try { text = this.vault.text(file.path); } catch { return null; }
    const cache: FakeCache = {};
    const fm = text.match(FRONTMATTER);
    if (fm) cache.frontmatter = parseYaml(fm[1]);
    const headings = text.split('\n').flatMap((line, i) => {
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      return h ? [{ level: h[1].length, heading: h[2].trim(), position: { start: { line: i } } }] : [];
    });
    if (headings.length) cache.headings = headings;
    return cache;
  }

  fileToLinktext(file: TFile, _sourcePath: string, omitMdExtension = true): string {
    const same = this.vault.getFiles().filter(f => f.basename === file.basename);
    const name = same.length > 1 ? file.path : file.name;
    return omitMdExtension && file.extension === 'md' ? name.replace(/\.md$/, '') : name;
  }

  getFirstLinkpathDest(link: string, _source: string): TFile | null {
    const target = link.replace(/\.md$/, '');
    return this.vault.getFiles().find(f => f.path.replace(/\.md$/, '') === target || f.basename === target) ?? null;
  }
}

export class FakeFileManager {
  constructor(private vault: FakeVault) {}

  async processFrontMatter(file: TFile, fn: (fm: Record<string, unknown>) => void): Promise<void> {
    const text = this.vault.text(file.path);
    const m = text.match(FRONTMATTER);
    const fm = m ? parseYaml(m[1]) : {};
    fn(fm);
    const body = m ? text.slice(m[0].length) : text;
    await this.vault.modify(file, `---\n${stringifyYaml(fm)}---\n${body}`);
  }

  async renameFile(file: TAbstractFile, newPath: string): Promise<void> {
    await this.vault.rename(file, newPath);
  }
}

export class FakeWorkspace extends Events {
  activeFile: TFile | null = null;
  activeView: unknown = null;
  leaves: { view: unknown }[] = [];
  getActiveFile(): TFile | null { return this.activeFile; }
  getActiveViewOfType<T>(type: abstract new (...a: never[]) => T): T | null {
    return this.activeView instanceof type ? this.activeView : null;
  }
  getLeavesOfType(_type: string): { view: unknown }[] { return this.leaves; }
  iterateAllLeaves(cb: (leaf: { view: unknown }) => void): void { this.leaves.forEach(cb); }
  getLeaf(): { openFile: (f: TFile) => Promise<void>; setViewState: (s: unknown) => Promise<void>; view: unknown } {
    return { openFile: async f => { this.activeFile = f; }, setViewState: async () => undefined, view: null };
  }
  getRightLeaf(): ReturnType<FakeWorkspace['getLeaf']> { return this.getLeaf(); }
  revealLeaf(): void { /* rien */ }
  setActiveLeaf(): void { /* rien */ }
  detachLeavesOfType(): void { /* rien */ }
  updateOptions(): void { /* rien */ }
  onLayoutReady(cb: () => void): void { cb(); }
}

export class FakeApp {
  enabledCorePlugins = new Set(['bases', 'canvas', 'page-preview']);
  internalPlugins = { getEnabledPluginById: (id: string) => (this.enabledCorePlugins.has(id) ? {} : null) };
  vault = new FakeVault();
  metadataCache = new FakeMetadataCache(this.vault);
  fileManager = new FakeFileManager(this.vault);
  workspace = new FakeWorkspace();

  /** Coffre de test : `{ 'Pièce/index.md': '…' }`. */
  static with(files: Record<string, string>): FakeApp {
    const app = new FakeApp();
    for (const [path, data] of Object.entries(files)) app.vault.put(path, data);
    return app;
  }

  file(path: string): TFile {
    const f = this.vault.getAbstractFileByPath(path);
    if (!(f instanceof TFile)) throw new Error(`pas un fichier : ${path}`);
    return f;
  }

  folder(path: string): TFolder {
    const f = this.vault.getAbstractFileByPath(path);
    if (!(f instanceof TFolder)) throw new Error(`pas un dossier : ${path}`);
    return f;
  }

  /** Chemins de tous les fichiers du coffre, triés. */
  paths(): string[] {
    return this.vault.getFiles().map(f => f.path).sort();
  }
}
