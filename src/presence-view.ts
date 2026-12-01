import { ItemView, MarkdownView, TAbstractFile, TFile, WorkspaceLeaf, debounce, type ViewStateResult } from 'obsidian';
import { createApp, type App as VueApp } from 'vue';
import type TheatreWriterPlugin from './main';
import { editorContent, playTitle, resolvePlay } from './assembler';
import { hueFor, parseCast } from './cast';
import { sceneNumberOf } from './numbering';
import { splitFrontmatter, SCENE_RE } from './parser';
import { buildPresence, splitScenes, type SceneText } from './presence';
import PresenceTable from './components/PresenceTable.vue';

export const PRESENCE_VIEW_TYPE = 'theatre-presence-view';

export interface PresenceData {
  title: string;
  message?: string;
  scenes: { short: string; title: string; replies: number }[];
  acts: { title: string; span: number }[];
  rows: { name: string; hue: number | null; replies: number[]; words: number[]; total: number }[];
  maxWords: number;
}

interface PlayScene extends SceneText {
  file: TFile;
  line: number | null;
}

export class PresenceView extends ItemView {
  private filePath  = '';
  private title     = '';
  private playScope = '';
  private scenes: PlayScene[] = [];
  private vueApp: VueApp | null = null;
  private vm: { refresh: () => Promise<void> } | null = null;
  private scheduleRefresh = debounce(() => void this.vm?.refresh(), 1000, true);

  constructor(leaf: WorkspaceLeaf, private plugin: TheatreWriterPlugin) {
    super(leaf);
  }

  getViewType()    { return PRESENCE_VIEW_TYPE; }
  getDisplayText() { return this.title ? `Présence — ${this.title}` : 'Tableau de présence'; }
  getIcon()        { return 'table'; }

  getState(): Record<string, unknown> {
    return { file: this.filePath };
  }

  async setState(state: { file?: string }, result: ViewStateResult): Promise<void> {
    this.filePath = state?.file ?? '';
    await super.setState(state, result);
    this.mount();
  }

  async onOpen(): Promise<void> {
    this.registerEvent(this.app.vault.on('modify', f => { if (this.concerns(f)) this.scheduleRefresh(); }));
  }

  async onClose(): Promise<void> {
    this.scheduleRefresh.cancel();
    this.vueApp?.unmount();
    this.vueApp = null;
    this.vm = null;
    this.contentEl.empty();
  }

  private concerns(f: TAbstractFile): boolean {
    return f.path === this.filePath || (this.playScope !== '' && f.path.startsWith(this.playScope));
  }

  private mount(): void {
    this.vueApp?.unmount();
    this.contentEl.empty();
    this.vueApp = createApp(PresenceTable, {
      load:        () => this.loadPresence(),
      onOpenScene: (index: number) => void this.openScene(index),
    });
    this.vm = this.vueApp.mount(this.contentEl) as unknown as { refresh: () => Promise<void> };
  }

  private async readScenes(file: TFile): Promise<PlayScene[]> {
    const play = resolvePlay(this.app, file);
    const read = async (f: TFile) => editorContent(this.app, f) ?? await this.app.vault.cachedRead(f);

    if (!play.root) {
      return splitScenes(await read(file)).map(s => ({ ...s, file, line: s.line }));
    }
    const root = play.root;
    return Promise.all(play.files.map(async f => {
      const body = splitFrontmatter(await read(f)).body;
      const head = body.split('\n').find(l => SCENE_RE.test(l.trim()));
      return {
        act:     f.parent && f.parent !== root ? f.parent.name : null,
        title:   head ? head.trim().match(SCENE_RE)![1] : f.basename,
        content: body,
        file:    f,
        line:    null,
      };
    }));
  }

  private async loadPresence(): Promise<PresenceData> {
    const empty = { scenes: [], acts: [], rows: [], maxWords: 0 };
    const file  = this.app.vault.getAbstractFileByPath(this.filePath);
    if (!(file instanceof TFile)) return { ...empty, title: '', message: 'Fichier introuvable.' };

    const play = resolvePlay(this.app, file);
    this.title     = play.root ? await playTitle(this.app, play.root) : file.basename;
    this.playScope = play.root && !play.root.isRoot() ? `${play.root.path}/` : '';
    this.scenes    = await this.readScenes(file);
    if (this.scenes.length === 0) {
      return { ...empty, title: this.title, message: 'Aucune scène (###) dans cette pièce.' };
    }

    const declared = play.castFile && this.app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages;
    const presence = buildPresence(this.scenes, parseCast(declared).map(m => m.name));
    const colors   = this.plugin.settings.characterColors;

    const acts: PresenceData['acts'] = [];
    for (const s of this.scenes) {
      const last = acts[acts.length - 1];
      if (last && last.title === (s.act ?? '')) last.span++;
      else acts.push({ title: s.act ?? '', span: 1 });
    }

    return {
      title:  this.title,
      scenes: this.scenes.map((s, i) => ({
        short:   String(sceneNumberOf(s.title) ?? i + 1),
        title:   s.act ? `${s.act} › ${s.title}` : s.title,
        replies: presence.rows.reduce((n, r) => n + r.replies[i], 0),
      })),
      acts:     acts.some(a => a.title) ? acts : [],
      rows:     presence.rows.map(r => ({ ...r, hue: colors ? hueFor(r.name) : null })),
      maxWords: presence.maxWords,
    };
  }

  private async openScene(index: number): Promise<void> {
    const scene = this.scenes[index];
    if (!scene) return;
    const opened = this.app.workspace.getLeavesOfType('markdown')
      .find(l => l.view instanceof MarkdownView && l.view.file?.path === scene.file.path);
    const leaf = opened ?? this.app.workspace.getLeaf('tab');
    await leaf.openFile(scene.file, { active: true, eState: scene.line === null ? undefined : { line: scene.line } });
  }
}
