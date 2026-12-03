import { MarkdownView, Notice, TFolder, type App, type Editor, type Menu, type TFile } from 'obsidian';
import { resolvePlayFrom, sidePlay, sortedMdFiles } from '../assembler';
import { insertNumberedScene, renumberInEditor } from '../editor-commands';
import { ConfirmModal } from '../modals/confirm-modal';
import { NewPlayModal } from '../modals/new-play-modal';
import { NewSceneModal } from '../modals/new-scene-modal';
import { renumberSplitScenes } from '../play-ops';
import { applySplit, planSplit, splitConflicts, splitSummary, type SplitPlan } from '../splitter';
import { activePlayFile, type Feature, type FeatureContext } from './feature';
import { attempt, notifyFailure } from '../ui/notify';
import { plural } from '../plural';

/** Pièces, actes et scènes : créer, insérer, renuméroter, découper. */
export const structureFeature: Feature = ctx => {
  const { plugin, app, host } = ctx;

  plugin.addCommand({
    id: 'new-play',
    name: 'Nouvelle pièce…',
    callback: () => new NewPlayModal(app, host.settings.authorName).open(),
  });

  plugin.addCommand({
    id: 'new-scene',
    name: 'Nouvelle scène…',
    checkCallback: (checking: boolean) => {
      const folder = newSceneFolder(app);
      if (!folder) return false;
      if (!checking) attempt('Préparation de la scène', () => openNewScene(ctx, folder));
      return true;
    },
  });

  plugin.addCommand({
    id: 'insert-scene',
    name: 'Insérer une scène numérotée',
    editorCallback: (editor: Editor) => insertNumberedScene(editor),
  });

  // Pièce découpée : renuméroter les fichiers ne demande pas d'éditeur, d'où le mode lecture accepté.
  plugin.addCommand({
    id: 'renumber',
    name: 'Renuméroter les actes et scènes',
    checkCallback: (checking: boolean) => {
      const view   = app.workspace.getActiveViewOfType(MarkdownView);
      const file   = view?.file ?? activePlayFile(app);
      if (!file) return false;
      const root   = resolvePlayFrom(app, file).root;
      const editor = view?.file === file && view.getMode() === 'source' ? view.editor : null;
      if (!root && !editor) return false;
      if (!checking) void renumber(ctx, editor, root);
      return true;
    },
  });

  plugin.addCommand({
    id: 'split-into-files',
    name: 'Découper en actes et scènes',
    checkCallback: (checking: boolean) => {
      const file = splitSource(app);
      if (!file) return false;
      if (!checking) void splitPlay(app, file);
      return true;
    },
  });

  plugin.registerEvent(app.workspace.on('file-menu', (menu: Menu, file) => {
    if (!(file instanceof TFolder)) return;
    menu.addItem(item => item
      .setTitle('Nouvelle pièce…')
      .setIcon('scroll-text')
      .onClick(() => new NewPlayModal(app, host.settings.authorName, file).open()));
    if (file.isRoot()) return;
    menu.addItem(item => item
      .setTitle('Nouvelle scène…')
      .setIcon('file-plus')
      .onClick(() => attempt('Préparation de la scène', () => openNewScene(ctx, file))));
  }));
};

/**
 * Dossier de la nouvelle scène : celui de la scène active (ou de la note, pour commencer une pièce) ;
 * depuis l'index, une fiche, le carnet ou une vue d'une pièce découpée, celui de sa dernière scène.
 */
function newSceneFolder(app: App): TFolder | null {
  const active = app.workspace.getActiveFile();
  const file   = activePlayFile(app) ?? active;
  if (!file) return null;
  const play    = resolvePlayFrom(app, file);
  const isScene = play.files.some(f => f.path === file.path);
  if (file === active && !sidePlay(app, file) && (isScene || !play.root)) {
    return file.parent && !file.parent.isRoot() ? file.parent : null;
  }
  if (!play.root) return null;
  return play.files[play.files.length - 1]?.parent ?? play.root;
}

/** Seule une pièce en un seul fichier se découpe, depuis elle-même ou un de ses dossiers annexes. */
function splitSource(app: App): TFile | null {
  const file = activePlayFile(app);
  if (!file) return null;
  const play = resolvePlayFrom(app, file);
  return play.root ? null : play.files[0] ?? null;
}

/** Les personnages proposés viennent de la scène active si elle est dans ce dossier, sinon de sa première scène. */
async function openNewScene({ app, host }: FeatureContext, folder: TFolder): Promise<void> {
  const active = app.workspace.getActiveFile();
  const anchor: TFile | null = active?.parent === folder ? active : sortedMdFiles(folder)[0] ?? active;
  const names  = anchor ? (await host.characters.playCast(anchor)).names : [];
  new NewSceneModal(app, folder, names).open();
}

/** Pièce découpée : ses fichiers, sans éditeur ; sinon les titres du fichier ouvert dans l'éditeur. */
async function renumber({ app }: FeatureContext, editor: Editor | null, root: TFolder | null): Promise<void> {
  try {
    const changed = root ? await renumberSplitScenes(app, root) : renumberInEditor(editor!);
    new Notice(changed === 0 ? 'La numérotation est déjà à jour.'
      : root ? `${plural(changed, 'scène renumérotée', 'scènes renumérotées')}.` : `${plural(changed, 'titre renuméroté', 'titres renumérotés')}.`);
  } catch (e) {
    notifyFailure('Renumérotation', e);
  }
}

const LISTED_CONFLICTS = 8;

/** Une pièce déjà découpée n'est réécrite qu'avec l'accord de l'auteur : ses retouches depuis seraient perdues. */
async function splitPlay(app: App, file: TFile): Promise<void> {
  try {
    const plan = await planSplit(app, file);
    if (!plan) {
      new Notice('Aucun acte (##) ni scène (###) trouvé dans le document.');
      return;
    }
    const replaced = splitConflicts(app, plan).map(path => path.slice(plan.folder.length + 1));
    if (!replaced.length) {
      await finishSplit(app, plan);
      return;
    }
    const hidden = replaced.length - LISTED_CONFLICTS;
    new ConfirmModal(app, {
      title:        'Découper en actes et scènes',
      paragraphs:   [`« ${plan.folder} » existe déjà. Ces fichiers seront remplacés par le texte de « ${file.basename} » :`],
      items:        hidden > 0 ? [...replaced.slice(0, LISTED_CONFLICTS), `… et ${plural(hidden, 'autre')}`] : replaced,
      after:        ['Ce qui a été retouché dans ces fichiers depuis le précédent découpage sera perdu.'],
      confirmLabel: 'Remplacer',
      action:       'Découpage',
      onConfirm:    () => finishSplit(app, plan),
    }).open();
  } catch (e) {
    notifyFailure('Découpage', e);
  }
}

async function finishSplit(app: App, plan: SplitPlan): Promise<void> {
  const result = await applySplit(app, plan);
  new Notice(splitSummary(plan, result));
  await app.workspace.getLeaf().openFile(result.index);
}
