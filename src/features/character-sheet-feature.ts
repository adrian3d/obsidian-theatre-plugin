import { Notice, TFile, type App } from 'obsidian';
import { CHARACTER_BLOCK, CharacterBlock } from '../character-block';
import { CHARACTER_PANEL_VIEW_TYPE, CharacterPanelView } from '../character-panel-view';
import { completeCharacterSheets, sheetPlan } from '../character-sheets';
import { CreateSheetsModal } from '../modals/create-sheets-modal';
import { activePlayFile, type Feature } from './feature';
import { attempt } from '../ui/notify';
import { plural } from '../plural';

/**
 * Fiches personnages enrichies : bloc « Dans la pièce » calculé en direct, fiches créées ou complétées d'un coup,
 * panneau latéral du personnage qui parle.
 */
export const characterSheetFeature: Feature = ({ plugin, app, host }) => {
  plugin.registerMarkdownCodeBlockProcessor(CHARACTER_BLOCK, (source, el, ctx) => {
    const sheet = app.vault.getAbstractFileByPath(ctx.sourcePath);
    if (sheet instanceof TFile) ctx.addChild(new CharacterBlock(el, app, host, sheet, source));
  });

  plugin.registerView(CHARACTER_PANEL_VIEW_TYPE, leaf => new CharacterPanelView(leaf, host));
  plugin.addCommand({
    id: 'character-panel',
    name: 'Panneau du personnage',
    callback: () => attempt('Ouverture du panneau', () => revealCharacterPanel(app)),
  });

  plugin.addCommand({
    id: 'complete-character-sheets',
    name: 'Créer et compléter les fiches personnages…',
    checkCallback: (checking: boolean) => {
      const file = activePlayFile(app);
      if (!file) return false;
      if (!checking) attempt('Création des fiches', () => chooseSheets(app, file));
      return true;
    },
  });
};

/** Les fiches à créer se choisissent (un petit rôle s'en passe) ; sans fiche à créer, les anciennes sont complétées aussitôt. */
async function chooseSheets(app: App, file: TFile): Promise<void> {
  const plan = await sheetPlan(app, file);
  const run  = async (names: string[]) => {
    const { created, completed } = await completeCharacterSheets(app, file, names, plan.outdated);
    new Notice(created + completed === 0
      ? 'Toutes les fiches personnages sont à jour.'
      : `Fiches personnages : ${plural(created, 'créée', 'créées')}, ${plural(completed, 'complétée', 'complétées')}.`);
  };
  if (plan.missing.length) new CreateSheetsModal(app, plan, run).open();
  else await run([]);
}

async function revealCharacterPanel(app: App): Promise<void> {
  const open = app.workspace.getLeavesOfType(CHARACTER_PANEL_VIEW_TYPE)[0];
  if (open) { app.workspace.revealLeaf(open); return; }
  const leaf = app.workspace.getRightLeaf(false);
  if (!leaf) return;
  await leaf.setViewState({ type: CHARACTER_PANEL_VIEW_TYPE, active: false });
  app.workspace.revealLeaf(leaf);
}
