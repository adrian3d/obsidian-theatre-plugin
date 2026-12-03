import { MarkdownView, Notice, TFile, type Editor, type Menu } from 'obsidian';
import { findSuspiciousNames } from '../cast';
import { CharacterPickerModal, openCharacterSheet } from '../character-sheets';
import { CharacterSuggest } from '../character-suggest';
import { insertStageDirection } from '../editor-commands';
import { InsertCharacterModal } from '../modals/insert-character-modal';
import { RenameCharacterModal } from '../modals/rename-character-modal';
import { CHARACTER_RE } from '../parser';
import { renameCharacterInPlay } from '../play-ops';
import { formatReadingView } from '../reading-view';
import { StageSuggest } from '../stage-suggest';
import { activePlayFile, type Feature, type FeatureContext } from './feature';
import { attempt } from '../ui/notify';
import { plural } from '../plural';

/** Répliques, didascalies et personnages : insertion, autocomplétion, renommage, fiches, mode lecture. */
export const replyFeature: Feature = ctx => {
  const { plugin, app, host } = ctx;

  plugin.registerMarkdownPostProcessor((el, info) => {
    const source = app.vault.getAbstractFileByPath(info.sourcePath);
    formatReadingView(el, {
      hue:       host.settings.characterColors ? name => host.hues.hueOf(source instanceof TFile ? source : null, name) : null,
      openSheet: source instanceof TFile ? name => void openCharacterSheet(app, source, name) : null,
    });
  });
  // Le mode lecture garde son rendu : une fiche qui change de groupe le fait redessiner.
  plugin.register(host.hues.changed.on(() => {
    for (const leaf of app.workspace.getLeavesOfType('markdown')) {
      if (leaf.view instanceof MarkdownView && leaf.view.getMode() === 'preview') leaf.view.previewMode.rerender(true);
    }
  }));
  plugin.registerEditorSuggest(new CharacterSuggest(app, host));
  plugin.registerEditorSuggest(new StageSuggest(app, host));

  plugin.addCommand({
    id: 'insert-character-line',
    name: 'Insérer une réplique…',
    hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'r' }],
    editorCallback: (editor: Editor, view) => attempt('Préparation de la réplique', () => openInsertCharacter(ctx, editor, view.file)),
  });

  plugin.addCommand({
    id: 'insert-stage-direction',
    name: 'Insérer une didascalie',
    hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'd' }],
    editorCallback: (editor: Editor) => insertStageDirection(editor),
  });

  plugin.addCommand({
    id: 'rename-character',
    name: 'Renommer un personnage…',
    checkCallback: (checking: boolean) => {
      const view = app.workspace.getActiveViewOfType(MarkdownView);
      const file = view?.file ?? activePlayFile(app);
      if (!file) return false;
      const content = view?.file === file ? view.editor.getValue() : undefined;
      if (!checking) attempt('Préparation du renommage', () => openRenameCharacter(ctx, file, content, null));
      return true;
    },
  });

  plugin.addCommand({
    id: 'character-sheet',
    name: 'Fiche du personnage…',
    checkCallback: (checking: boolean) => {
      const view = app.workspace.getActiveViewOfType(MarkdownView);
      const file = view?.file ?? activePlayFile(app);
      if (!file) return false;
      if (!checking) attempt('Ouverture de la fiche', () => openSheetFromView(ctx, view?.file === file ? view : null, file));
      return true;
    },
  });

  plugin.registerEvent(app.workspace.on('editor-menu', (menu: Menu, editor: Editor, info) => {
    const file = info.file;
    const m    = editor.getLine(editor.getCursor().line).trim().match(CHARACTER_RE);
    if (!file || !m) return;
    const name = m[1].trim();
    menu.addItem(item => item
      .setTitle(`Fiche de ${name}`)
      .setIcon('user')
      .onClick(() => void openCharacterSheet(app, file, name)));
    menu.addItem(item => item
      .setTitle(`Renommer le personnage ${name}…`)
      .setIcon('pencil')
      .onClick(() => void openRenameCharacter(ctx, file, editor.getValue(), name)));
  }));
};

async function openInsertCharacter({ app, host }: FeatureContext, editor: Editor, file: TFile | null): Promise<void> {
  const choices = file ? await host.characters.choices(file, editor.getValue(), editor.getCursor().line) : [];
  new InsertCharacterModal(app, editor, choices).open();
}

/** Personnages de la pièce, du plus bavard au plus discret, rôles muets de la distribution à la fin. */
async function charactersByReplies({ host }: FeatureContext, file: TFile, content: string | undefined) {
  const cast       = await host.characters.playCast(file, content);
  const characters = [...cast.counts].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
  for (const m of cast.cast) {
    if (!cast.counts.has(m.name)) characters.push({ name: m.name, count: 0 });
  }
  return { cast, characters };
}

/** `content` : le texte de l'éditeur s'il montre `file`, sinon le disque fait foi. */
async function openRenameCharacter(ctx: FeatureContext, file: TFile, content: string | undefined, from: string | null): Promise<void> {
  const { app, host } = ctx;
  const { cast, characters } = await charactersByReplies(ctx, file, content);
  if (characters.length === 0) {
    new Notice('Aucun personnage dans cette pièce.');
    return;
  }
  const suggestion = from ? findSuspiciousNames(cast.counts, cast.cast).get(from)?.suggestion : undefined;

  new RenameCharacterModal(app, characters, from ?? '', suggestion ?? '', async ({ from: oldName, to, alsoInText }) => {
    const summary = await renameCharacterInPlay(app, host.settings, file, oldName, to, alsoInText);
    await host.saveSettings();
    const sheet = summary.sheet === 'renamed' ? ' Fiche renommée.' : summary.sheet === 'merged' ? ' Fiches fusionnées.' : '';
    const markers = summary.markers ? `, ${plural(summary.markers, 'repère de rapport', 'repères de rapport')}` : '';
    new Notice(`${oldName} → ${to} : ${plural(summary.labels, 'réplique')}, ${plural(summary.mentions, 'mention')}${markers} `
      + `dans ${plural(summary.files, 'fichier')}.${sheet}`);
  }).open();
}

/** Personnage de la réplique sous le curseur, sinon choix dans la pièce ; hors de l'éditeur, toujours au choix. */
async function openSheetFromView({ app, host }: FeatureContext, view: MarkdownView | null, file: TFile): Promise<void> {
  if (view?.getMode() === 'source') {
    const m = view.editor.getLine(view.editor.getCursor().line).trim().match(CHARACTER_RE);
    if (m) return openCharacterSheet(app, file, m[1].trim());
  }
  const names = (await host.characters.castFrom(file, view?.editor.getValue())).names;
  new CharacterPickerModal(app, names, name => void openCharacterSheet(app, file, name)).open();
}
