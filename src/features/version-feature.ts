import { Notice, type App, type TFile } from 'obsidian';
import { SaveVersionModal } from '../modals/save-version-modal';
import { VERSION_VIEW_TYPE, VersionDiffView } from '../version-view';
import { VersionPickerModal, listVersions, saveVersion } from '../versions';
import { activeMarkdownFile, type Feature } from './feature';
import { openPlayView } from '../ui/open-at';
import { attempt } from '../ui/notify';

/** Versions de la pièce : enregistrer, comparer avec la pièce actuelle. */
export const versionFeature: Feature = ({ plugin, app }) => {
  plugin.registerView(VERSION_VIEW_TYPE, leaf => new VersionDiffView(leaf));

  plugin.addCommand({
    id: 'save-version',
    name: 'Enregistrer une version de la pièce…',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (!checking) openSaveVersion(app, file);
      return true;
    },
  });

  plugin.addCommand({
    id: 'compare-version',
    name: 'Comparer avec une version…',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (!checking) openCompareVersion(app, file);
      return true;
    },
  });
};

function openSaveVersion(app: App, file: TFile): void {
  const today = new Date().toLocaleDateString('fr-FR', { dateStyle: 'long' });
  new SaveVersionModal(app, `Version du ${today}`, async label => {
    const version = await saveVersion(app, file, label);
    new Notice(`Version « ${label} » enregistrée : ${version.path}.`);
  }).open();
}

function openCompareVersion(app: App, file: TFile): void {
  const versions = listVersions(app, file);
  if (versions.length === 0) {
    new Notice('Aucune version enregistrée pour cette pièce.');
    return;
  }
  new VersionPickerModal(app, versions, v => attempt('Comparaison', () => openPlayView(app, VERSION_VIEW_TYPE, file, { version: v.file.path }))).open();
}
