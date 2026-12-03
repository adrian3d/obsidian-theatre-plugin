import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { castingPages, isCastingPage, loadCasting } from '../../src/casting-query';
import { assignRole, copyCasting, syncCastingPages } from '../../src/casting-ops';
import { renameCharacterInPlay } from '../../src/play-ops';
import { DEFAULT_SETTINGS } from '../../src/types';

const SETTINGS = { characterColors: false, wordsPerMinute: 1 };

const SPLIT = {
  'H/index.md': '---\npersonnages:\n  - HAMLET\n  - POLONIUS\n  - LE SPECTRE\n---\n# Hamlet\n',
  'H/Acte I/Scène 1.md': '### Scène 1\n\n**LE SPECTRE :** Venge-moi.\n\n**HAMLET :** Je le jure.',
  'H/Acte I/Scène 2.md': '### Scène 2\n\n**POLONIUS :** Monseigneur.\n\n**HAMLET :** Des mots.\n\n**POLONIUS :** Encore.',
};

describe('loadCasting', () => {
  it('sans page : tous les rôles sans comédien, ni conflit ni statistique', async () => {
    const app = FakeApp.with(SPLIT);
    const { data } = await loadCasting(app as never, app.file('H/Acte I/Scène 1.md') as never, SETTINGS, null);

    expect(data.title).toBe('Hamlet');
    expect(data.page).toBeNull();
    expect(data.roles.map(r => [r.name, r.actor, r.replies])).toEqual([['HAMLET', null, 2], ['POLONIUS', null, 2], ['LE SPECTRE', null, 1]]);
    expect(data.actors).toEqual([]);
    expect(data.scenes.map(s => s.title)).toEqual(['Acte I › Scène 1', 'Acte I › Scène 2']);
  });

  it('lit la page du carnet : statistiques par comédien et conflits avec leur message', async () => {
    const app = FakeApp.with({
      ...SPLIT,
      'H/Carnet/Répartition des rôles.md': '---\nHAMLET: Camille\nPOLONIUS: Marc\nLE SPECTRE: Marc\ntags: essai\n---\n# Répartition des rôles\n',
    });
    const { data } = await loadCasting(app as never, app.file('H/index.md') as never, SETTINGS, null);

    expect(data.page).toBe('H/Carnet/Répartition des rôles.md');
    expect(data.actors.map(a => [a.name, a.roles, a.replies, a.words, a.duration, a.scenes, a.pct])).toEqual([
      ['Camille', ['HAMLET'], 2, 5, '5 min', 2, 63],
      ['Marc', ['POLONIUS', 'LE SPECTRE'], 3, 3, '3 min', 2, 38],
    ]);
    expect(data.issues).toEqual([]);
  });

  it('choisit l’hypothèse demandée parmi les pages « Répartition des rôles… »', async () => {
    const app = FakeApp.with({
      ...SPLIT,
      'H/Carnet/Répartition des rôles.md': '---\nHAMLET: Camille\n---\n',
      'H/Carnet/Répartition des rôles 2.md': '---\nHAMLET: Marc\nLE SPECTRE: Marc\n---\n',
      'H/Carnet/Relations.md': '# Relations\n',
    });
    const from = app.file('H/index.md') as never;
    const { data } = await loadCasting(app as never, from, SETTINGS, 'H/Carnet/Répartition des rôles 2.md');

    expect(data.pages.map(p => p.name)).toEqual(['Répartition des rôles', 'Répartition des rôles 2']);
    expect(data.issues.map(i => [i.kind, i.message, i.scene])).toEqual([
      ['together', 'Marc joue LE SPECTRE et HAMLET, qui se donnent la réplique.', 0],
    ]);
    expect(isCastingPage(app as never, app.file('H/Carnet/Répartition des rôles 2.md') as never)).toBe(true);
    expect(isCastingPage(app as never, app.file('H/Carnet/Relations.md') as never)).toBe(false);
  });

  it('pièce en un seul fichier : la page vit dans le carnet à côté', async () => {
    const app = FakeApp.with({
      'Pièce.md': '# Pièce\n\n### Scène 1\n\n**A :** un\n\n**C :** trois\n\n**B :** deux\n',
      'Pièce - Carnet/Répartition des rôles.md': '---\nA: Léa\nB: Léa\n---\n',
    });
    const { data } = await loadCasting(app as never, app.file('Pièce.md') as never, SETTINGS, null);
    expect(data.issues.map(i => i.kind)).toEqual(['quick-change']);
  });
});

describe('assignRole et copyCasting', () => {
  it('crée la page au premier rôle avec tous les rôles de la distribution, puis remplace ou vide le comédien sans déplacer la ligne', async () => {
    const app = FakeApp.with(SPLIT);
    const from = app.file('H/index.md') as never;

    const page = await assignRole(app as never, from, null, 'hamlet', '  Camille  Roux ');
    expect(page.path).toBe('H/Carnet/Répartition des rôles.md');
    expect(app.vault.text(page.path)).toMatch(/^---\nHAMLET: Camille Roux\nPOLONIUS: \nLE SPECTRE: \n---\n# Répartition des rôles\n/);

    await assignRole(app as never, from, page.path, 'POLONIUS', 'Marc');
    await assignRole(app as never, from, page.path, 'HAMLET', '');
    expect(app.vault.text(page.path)).toMatch(/^---\nHAMLET: \nPOLONIUS: Marc\nLE SPECTRE: \n---\n/);
  });

  it('chaque hypothèse reçoit une ligne vide pour les rôles entrés dans la distribution', async () => {
    const app = FakeApp.with({
      ...SPLIT,
      'H/Carnet/Répartition des rôles.md': '---\nHAMLET: Camille\n---\n# Répartition des rôles\n',
      'H/Carnet/Répartition des rôles 2.md': '---\nHAMLET: Marc\nPOLONIUS: Zoé\nLE SPECTRE: Zoé\n---\n',
    });

    const done = await syncCastingPages(app as never, app.file('H/index.md') as never);

    expect(done.map(f => f.path)).toEqual(['H/Carnet/Répartition des rôles.md']);
    expect(app.vault.text('H/Carnet/Répartition des rôles.md')).toBe('---\nHAMLET: Camille\nPOLONIUS: \nLE SPECTRE: \n---\n# Répartition des rôles\n');
  });

  it('une nouvelle hypothèse copie celle affichée sous le premier nom libre', async () => {
    const app = FakeApp.with({ ...SPLIT, 'H/Carnet/Répartition des rôles.md': '---\nHAMLET: Camille\n---\n# Répartition des rôles\n' });
    const from = app.file('H/index.md') as never;

    const copy = await copyCasting(app as never, from, 'H/Carnet/Répartition des rôles.md');
    const next = await copyCasting(app as never, from, copy.path);

    expect([copy.path, next.path]).toEqual(['H/Carnet/Répartition des rôles 2.md', 'H/Carnet/Répartition des rôles 3.md']);
    expect(app.vault.text(next.path)).toBe('---\nHAMLET: Camille\n---\n# Répartition des rôles\n');
    expect(castingPages(app as never, { root: app.folder('H'), files: [] } as never).map(f => f.basename))
      .toEqual(['Répartition des rôles', 'Répartition des rôles 2', 'Répartition des rôles 3']);
  });
});

describe('renommage d’un personnage', () => {
  it('le rôle garde son comédien dans chaque hypothèse', async () => {
    const app = FakeApp.with({
      ...SPLIT,
      'H/Carnet/Répartition des rôles.md': '---\nPOLONIUS: Marc\nHAMLET: Camille\n---\n',
      'H/Carnet/Répartition des rôles 2.md': '---\nPOLONIUS: Zoé\nCORAMBIS: Léa\n---\n',
    });
    const settings = structuredClone(DEFAULT_SETTINGS);

    await renameCharacterInPlay(app as never, settings, app.file('H/index.md') as never, 'POLONIUS', 'CORAMBIS', false);

    expect(app.vault.text('H/Carnet/Répartition des rôles.md')).toBe('---\nHAMLET: Camille\nCORAMBIS: Marc\n---\n');
    expect(app.vault.text('H/Carnet/Répartition des rôles 2.md')).toBe('---\nCORAMBIS: Léa\n---\n');
  });
});
