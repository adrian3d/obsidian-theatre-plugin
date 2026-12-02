import { MarkdownView, Notice, TFolder, type Editor, type Menu, type TFile } from 'obsidian';
import { resolvePlay, sortedMdFiles } from '../assembler';
import { insertNumberedScene, renumberInEditor } from '../editor-commands';
import { NewPlayModal } from '../modals/new-play-modal';
import { NewSceneModal } from '../modals/new-scene-modal';
import { renumberSplitScenes } from '../play-ops';
import { splitPlayIntoFiles } from '../splitter';
import type { Feature, FeatureContext } from './feature';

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
      const folder = app.workspace.getActiveFile()?.parent;
      if (!folder || folder.isRoot()) return false;
      if (!checking) void openNewScene(ctx, folder);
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
      const view = app.workspace.getActiveViewOfType(MarkdownView);
      if (!view?.file) return false;
      const root = resolvePlay(app, view.file).root;
      if (!root && view.getMode() !== 'source') return false;
      if (!checking) void renumber(ctx, view, root);
      return true;
    },
  });

  plugin.addCommand({
    id: 'split-into-files',
    name: 'Découper en actes/scènes (dossiers + fichiers)',
    checkCallback: (checking: boolean) => {
      const file = app.workspace.getActiveFile();
      if (!file) return false;
      if (!checking) splitPlayIntoFiles(app, file);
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
      .onClick(() => void openNewScene(ctx, file)));
  }));
};

/** Les personnages proposés viennent de la scène active si elle est dans ce dossier, sinon de sa première scène. */
async function openNewScene({ app, host }: FeatureContext, folder: TFolder): Promise<void> {
  const active = app.workspace.getActiveFile();
  const anchor: TFile | null = active?.parent === folder ? active : sortedMdFiles(folder)[0] ?? active;
  const names  = anchor ? (await host.characters.playCast(anchor)).names : [];
  new NewSceneModal(app, folder, names).open();
}

async function renumber({ app }: FeatureContext, view: MarkdownView, root: TFolder | null): Promise<void> {
  try {
    const changed = root ? await renumberSplitScenes(app, root) : renumberInEditor(view.editor);
    new Notice(changed === 0 ? 'La numérotation est déjà à jour.'
      : root ? `${changed} scène(s) renumérotée(s).` : `${changed} titre(s) renuméroté(s).`);
  } catch (e) {
    new Notice((e as Error).message);
  }
}
