import { describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { openMarkdownView } from '../obsidian/fake-editor';
import { CharacterPickerModal, openCharacterSheet } from '../../src/character-sheets';

const play = () => FakeApp.with({
  'Hamlet/index.md': '---\npersonnages:\n  - HAMLET, prince de Danemark\n---\n# Hamlet\n',
  'Hamlet/Acte I/Scène 1.md': '**HAMLET :** Être.',
});

describe('openCharacterSheet', () => {
  it('crée la fiche dans Personnages/ avec la description de la distribution, puis l’ouvre dans un nouvel onglet', async () => {
    const app = play();
    const getLeaf = vi.spyOn(app.workspace, 'getLeaf');

    await openCharacterSheet(app as never, app.file('Hamlet/Acte I/Scène 1.md') as never, 'hamlet');

    expect(app.vault.text('Hamlet/Personnages/hamlet.md')).toBe([
      '# hamlet', '', '> prince de Danemark', '',
      '## Portrait', '', '',
      '## Dans la pièce', '', '',
      '## Relations', '',
    ].join('\n'));
    expect(getLeaf).toHaveBeenCalledWith('tab');
    expect(app.workspace.getActiveFile()).toBe(app.file('Hamlet/Personnages/hamlet.md'));
  });

  it('crée une fiche sans citation pour un personnage absent de la distribution, à côté d’un fichier unique', async () => {
    const app = FakeApp.with({ 'Théâtre/Farce.md': '# Farce\n\n**M. DUPONT/FILS :** Oui.' });

    await openCharacterSheet(app as never, app.file('Théâtre/Farce.md') as never, 'M. DUPONT/FILS');

    expect(app.vault.text('Théâtre/Farce - Personnages/M. DUPONT-FILS.md')).toBe(
      '# M. DUPONT/FILS\n\n## Portrait\n\n\n## Dans la pièce\n\n\n## Relations\n',
    );
  });

  it('depuis le carnet de la pièce, range la fiche avec la pièce', async () => {
    const app = play();
    app.vault.put('Hamlet/Carnet/Carnet.md', '# Carnet — Hamlet\n');

    await openCharacterSheet(app as never, app.file('Hamlet/Carnet/Carnet.md') as never, 'OPHÉLIE');

    expect(app.vault.text('Hamlet/Personnages/OPHÉLIE.md')).toMatch(/^# OPHÉLIE\n/);
  });

  it('ne recrée pas une fiche existante', async () => {
    const app = play();
    app.vault.put('Hamlet/Personnages/HAMLET.md', 'mes notes');

    await openCharacterSheet(app as never, app.file('Hamlet/index.md') as never, 'HAMLET');

    expect(app.vault.text('Hamlet/Personnages/HAMLET.md')).toBe('mes notes');
    expect(app.workspace.getActiveFile()).toBe(app.file('Hamlet/Personnages/HAMLET.md'));
  });

  it('active l’onglet déjà ouvert sur la fiche au lieu d’en ouvrir un autre', async () => {
    const app = play();
    app.vault.put('Hamlet/Personnages/HAMLET.md', 'mes notes');
    openMarkdownView(app, app.file('Hamlet/Personnages/HAMLET.md'), 'mes notes');
    const setActiveLeaf = vi.spyOn(app.workspace, 'setActiveLeaf');
    const getLeaf = vi.spyOn(app.workspace, 'getLeaf');

    await openCharacterSheet(app as never, app.file('Hamlet/index.md') as never, 'HAMLET');

    expect(setActiveLeaf).toHaveBeenCalledWith(app.workspace.leaves[0], { focus: true });
    expect(getLeaf).not.toHaveBeenCalled();
  });
});

describe('CharacterPickerModal', () => {
  it('propose les noms tels quels et transmet le nom choisi', () => {
    const chosen: string[] = [];
    const modal = new CharacterPickerModal(new FakeApp() as never, ['HAMLET', 'OPHÉLIE'], n => chosen.push(n));

    modal.onChooseItem(modal.getItems()[1]);

    expect(modal.getItems().map(n => modal.getItemText(n))).toEqual(['HAMLET', 'OPHÉLIE']);
    expect(chosen).toEqual(['OPHÉLIE']);
  });
});
