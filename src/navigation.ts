import { App, FuzzySuggestModal, MarkdownView, Notice, TFile } from 'obsidian';
import { resolvePlayFrom } from './assembler';
import { ACT_RE, SCENE_RE, frontmatterLineCount } from './parser';

export interface SceneTarget {
  label: string;
  file: TFile;
  /** Ligne du titre dans une pièce en un seul fichier ; null pour un fichier de scène. */
  line: number | null;
  isScene: boolean;
}

export function sceneTargets(app: App, file: TFile, content: string | null): SceneTarget[] {
  const play = resolvePlayFrom(app, file);
  if (play.root) {
    return play.files.map(f => ({
      label:   f.parent && f.parent !== play.root ? `${f.parent.name} › ${f.basename}` : f.basename,
      file:    f,
      line:    null,
      isScene: true,
    }));
  }
  if (content === null) return [];

  const lines   = content.split('\n');
  const targets: SceneTarget[] = [];
  let act: string | null = null;
  for (let i = frontmatterLineCount(lines); i < lines.length; i++) {
    const t = lines[i].trim();
    const a = t.match(ACT_RE);
    if (a) {
      act = a[1];
      targets.push({ label: act, file, line: i, isScene: false });
      continue;
    }
    const s = t.match(SCENE_RE);
    if (s) targets.push({ label: act ? `${act} › ${s[1]}` : s[1], file, line: i, isScene: true });
  }
  return targets;
}

export async function openTarget(app: App, target: SceneTarget): Promise<void> {
  if (target.line === null) {
    await app.workspace.getLeaf(false).openFile(target.file);
    return;
  }
  const view = app.workspace.getActiveViewOfType(MarkdownView);
  if (view?.file?.path !== target.file.path) return;
  if (view.getMode() === 'preview') {
    view.currentMode.applyScroll(target.line);
    return;
  }
  const pos = { line: target.line, ch: 0 };
  view.editor.setCursor(pos);
  view.editor.scrollIntoView({ from: pos, to: pos }, true);
  view.editor.focus();
}

/** Ligne courante : le curseur en édition, le haut de la page en mode lecture. */
function currentLine(view: MarkdownView): number {
  return view.getMode() === 'preview' ? Math.floor(view.currentMode.getScroll()) : view.editor.getCursor().line;
}

export async function stepScene(app: App, view: MarkdownView, direction: 1 | -1): Promise<void> {
  if (!view.file) return;
  const file   = view.file;
  const scenes = sceneTargets(app, file, view.editor.getValue()).filter(t => t.isScene);
  let target: SceneTarget | undefined;

  if (scenes.length > 0 && scenes[0].line === null) {
    const i = scenes.findIndex(t => t.file.path === file.path);
    target = i === -1 ? (direction > 0 ? scenes[0] : undefined) : scenes[i + direction];
  } else {
    const line = currentLine(view);
    let current = -1;
    scenes.forEach((t, i) => { if (t.line! <= line) current = i; });
    target = direction > 0 ? scenes[current + 1] : current > 0 ? scenes[current - 1] : undefined;
  }

  if (!target) {
    new Notice(scenes.length === 0 ? 'Aucune scène trouvée.' : direction > 0 ? 'Dernière scène.' : 'Première scène.');
    return;
  }
  await openTarget(app, target);
}

export class SceneSuggestModal extends FuzzySuggestModal<SceneTarget> {
  constructor(app: App, private targets: SceneTarget[]) {
    super(app);
    this.setPlaceholder('Aller à la scène…');
  }

  getItems(): SceneTarget[] {
    return this.targets;
  }

  getItemText(target: SceneTarget): string {
    return target.label;
  }

  onChooseItem(target: SceneTarget): void {
    void openTarget(this.app, target);
  }
}
