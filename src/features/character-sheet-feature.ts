import { Notice, TFile } from 'obsidian';
import { CHARACTER_BLOCK, CharacterBlock } from '../character-block';
import { completeCharacterSheets } from '../character-sheets';
import { activeMarkdownFile, type Feature } from './feature';

/** Fiches personnages enrichies : bloc « Dans la pièce » calculé en direct, fiches créées ou complétées d'un coup. */
export const characterSheetFeature: Feature = ({ plugin, app, host }) => {
  plugin.registerMarkdownCodeBlockProcessor(CHARACTER_BLOCK, (source, el, ctx) => {
    const sheet = app.vault.getAbstractFileByPath(ctx.sourcePath);
    if (sheet instanceof TFile) ctx.addChild(new CharacterBlock(el, app, host, sheet, source));
  });

  plugin.addCommand({
    id: 'complete-character-sheets',
    name: 'Créer et compléter les fiches personnages',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (checking) return true;
      void completeCharacterSheets(app, file).then(({ created, completed }) => {
        new Notice(created + completed === 0
          ? 'Toutes les fiches personnages sont à jour.'
          : `Fiches personnages : ${created} créée(s), ${completed} complétée(s).`);
      });
      return true;
    },
  });
};
