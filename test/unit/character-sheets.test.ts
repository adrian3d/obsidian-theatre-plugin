import { describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { openMarkdownView } from '../obsidian/fake-editor';
import { CharacterPickerModal, completeCharacterSheets, openCharacterSheet, sheetPlan, withPresenceBlock } from '../../src/character-sheets';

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
      '---', 'personnage: hamlet', 'âge: ', 'emploi: ', 'groupe: ', 'relations: []', '---',
      '# hamlet', '', '> prince de Danemark', '',
      '## Portrait', '', '',
      '## Dans la pièce', '', '```theatre-personnage', '```', '',
      '## Rapports', '',
    ].join('\n'));
    expect(app.metadataCache.getFileCache(app.file('Hamlet/Personnages/hamlet.md'))?.frontmatter)
      .toEqual({ personnage: 'hamlet', 'âge': null, emploi: null, groupe: null, relations: [] });
    expect(getLeaf).toHaveBeenCalledWith('tab');
    expect(app.workspace.getActiveFile()).toBe(app.file('Hamlet/Personnages/hamlet.md'));
  });

  it('crée une fiche sans citation pour un personnage absent de la distribution, à côté d’un fichier unique', async () => {
    const app = FakeApp.with({ 'Théâtre/Farce.md': '# Farce\n\n**M. DUPONT/FILS :** Oui.' });

    await openCharacterSheet(app as never, app.file('Théâtre/Farce.md') as never, 'M. DUPONT/FILS');

    expect(app.vault.text('Théâtre/Farce - Personnages/M. DUPONT-FILS.md')).toBe(
      '---\npersonnage: M. DUPONT/FILS\nâge: \nemploi: \ngroupe: \nrelations: []\n---\n# M. DUPONT/FILS\n\n## Portrait\n\n\n## Dans la pièce\n\n```theatre-personnage\n```\n\n## Rapports\n',
    );
  });

  it('depuis le carnet de la pièce, range la fiche avec la pièce', async () => {
    const app = play();
    app.vault.put('Hamlet/Carnet/Carnet.md', '# Carnet — Hamlet\n');

    await openCharacterSheet(app as never, app.file('Hamlet/Carnet/Carnet.md') as never, 'OPHÉLIE');

    expect(app.vault.text('Hamlet/Personnages/OPHÉLIE.md')).toMatch(/\n# OPHÉLIE\n/);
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
    const openFile = vi.fn(async () => undefined);
    Object.assign(app.workspace.leaves[0], { openFile });
    const getLeaf = vi.spyOn(app.workspace, 'getLeaf');

    await openCharacterSheet(app as never, app.file('Hamlet/index.md') as never, 'HAMLET');

    expect(openFile).toHaveBeenCalledWith(app.file('Hamlet/Personnages/HAMLET.md'), { active: true, eState: undefined });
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

describe('withPresenceBlock', () => {
  it('ajoute le bloc sous « ## Dans la pièce » d’une ancienne fiche', () => {
    expect(withPresenceBlock('# HAMLET\n\n## Dans la pièce\n\nMes notes.\n\n## Rapports\n'))
      .toBe('# HAMLET\n\n## Dans la pièce\n\n```theatre-personnage\n```\n\nMes notes.\n\n## Rapports\n');
  });

  it('ajoute la rubrique à la fin d’une fiche qui ne l’a pas', () => {
    expect(withPresenceBlock('# HAMLET\n\nMes notes.')).toBe('# HAMLET\n\nMes notes.\n\n## Dans la pièce\n\n```theatre-personnage\n```\n');
  });

  it('ne touche pas à une fiche qui a déjà le bloc', () => {
    const sheet = '# HAMLET\n\n```theatre-personnage\n```\n';
    expect(withPresenceBlock(sheet)).toBe(sheet);
  });
});

describe('sheetPlan et completeCharacterSheets', () => {
  const PLAY = {
    'H/index.md': '---\npersonnages:\n  - HAMLET, prince\n  - SPECTRE\n  - LE GARDE\n---\n# Hamlet\n',
    'H/Acte I/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.\n\n**OPHÉLIE :** Non.\n\n**OPHÉLIE :** Jamais.\n\n**LE GARDE :** Le roi !',
    'H/Personnages/HAMLET.md': '# HAMLET\n\nMes notes.',
    'H/Personnages/SPECTRE.md': '# SPECTRE\n\n```theatre-personnage\n```\n',
  };

  it('liste les fiches manquantes (distribution et répliques) et les anciennes à compléter, sans rien écrire', async () => {
    const app  = FakeApp.with(PLAY);
    const plan = await sheetPlan(app as never, app.file('H/Acte I/Scène 1.md') as never);

    expect(plan.missing).toEqual([{ name: 'LE GARDE', replies: 1 }, { name: 'OPHÉLIE', replies: 2 }]);
    expect(plan.outdated.map(f => f.path)).toEqual(['H/Personnages/HAMLET.md']);
    expect(app.vault.getAbstractFileByPath('H/Personnages/OPHÉLIE.md')).toBeNull();
  });

  it('ne crée que les fiches choisies, complète les anciennes ; le petit rôle laissé de côté reste sans fiche', async () => {
    const app  = FakeApp.with(PLAY);
    const from = app.file('H/Acte I/Scène 1.md') as never;
    const plan = await sheetPlan(app as never, from);

    const result = await completeCharacterSheets(app as never, from, ['OPHÉLIE'], plan.outdated);

    expect(result).toEqual({ created: 1, completed: 1 });
    expect(app.vault.text('H/Personnages/OPHÉLIE.md')).toMatch(/^---\npersonnage: OPHÉLIE\n/);
    expect(app.vault.getAbstractFileByPath('H/Personnages/LE GARDE.md')).toBeNull();
    expect(app.vault.text('H/Personnages/HAMLET.md')).toBe('# HAMLET\n\nMes notes.\n\n## Dans la pièce\n\n```theatre-personnage\n```\n');
    expect(app.vault.text('H/Personnages/SPECTRE.md')).toBe('# SPECTRE\n\n```theatre-personnage\n```\n');
    expect(app.vault.text('H/index.md')).toContain('  - OPHÉLIE\n');
  });

  it('ne fait rien la seconde fois', async () => {
    const app  = FakeApp.with({ 'H/index.md': '# H\n', 'H/Scène 1.md': '**A :** a' });
    const from = app.file('H/Scène 1.md') as never;
    await completeCharacterSheets(app as never, from, ['A'], []);
    expect(await sheetPlan(app as never, from)).toEqual({ missing: [], outdated: [] });
    expect(await completeCharacterSheets(app as never, from, ['A'], [])).toEqual({ created: 0, completed: 0 });
  });
});
