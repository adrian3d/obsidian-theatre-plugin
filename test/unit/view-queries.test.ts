import { hueFor } from '../../src/cast';
import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { loadStats } from '../../src/stats-query';
import { loadPresence } from '../../src/presence-query';
import { loadVersionDiff } from '../../src/version-query';
import { DEFAULT_SETTINGS } from '../../src/types';

const SINGLE = [
  '# Pièce', '',
  '## Acte I', '',
  '### Scène 1 - Le quai', '',
  '**HAMLET :** Être ou ne pas être.', '',
  '**OPHÉLIE :** Mon seigneur.', '',
  '**HAMLET :** Va.', '',
  '### Scène 2 - La nuit', '',
  '**HAMLET :** Seul.', '',
].join('\n');

const SPLIT = {
  'H/index.md': '---\npersonnages:\n  - HAMLET\n  - HORATIO\n---\n# Hamlet\n',
  'H/Acte I/Scène 1 - Terrasse.md': '### Scène 1 - Terrasse\n\n**HAMLET :** Qui va là ?\n\n**HAMLET :** Parle.\n',
  'H/Acte I/Scène 2 - Salle.md': '### Scène 2 - Salle\n\n**OPHÉLIE :** Mon seigneur.\n',
  'H/Acte II/Scène 1 - Couloir.md': '### Scène 1 - Couloir\n\n**HAMLET :** Des mots.\n',
};

const settings = { ...DEFAULT_SETTINGS, wordsPerMinute: 130, dailyWordGoal: 0, writingLog: {} };

describe('loadStats', () => {
  it('sans fichier Markdown actif : invite à ouvrir une pièce', async () => {
    const stats = await loadStats(new FakeApp() as never, null, settings, 0);
    expect(stats.message).toBe('Ouvrez un fichier de pièce.');
    expect(stats.rows).toEqual([]);
  });

  it('fichier seul : répliques par personnage, du plus bavard au moins bavard', async () => {
    const app = FakeApp.with({ 'P/Pièce.md': SINGLE });

    const stats = await loadStats(app as never, app.file('P/Pièce.md') as never, settings, 0);

    expect(stats.sourceLabel).toBe('Pièce');
    expect(stats.rows.map(r => [r.name, r.count, r.pct, r.width])).toEqual([
      ['HAMLET', 3, 75, 100],
      ['OPHÉLIE', 1, 25, 33],
    ]);
    expect(stats.replies).toBe(4);
  });

  it('une scène d’une pièce découpée : toute la pièce, sous son titre, comme les autres vues', async () => {
    const app = FakeApp.with(SPLIT);

    const stats = await loadStats(app as never, app.file('H/Acte I/Scène 2 - Salle.md') as never, settings, 0);

    expect(stats.sourceLabel).toBe('Hamlet');
    expect(stats.rows.map(r => [r.name, r.count])).toEqual([['HAMLET', 3], ['OPHÉLIE', 1]]);
  });

  it('index.md d’une pièce découpée : toute la pièce, sous son titre', async () => {
    const app = FakeApp.with(SPLIT);

    const stats = await loadStats(app as never, app.file('H/index.md') as never, settings, 0);

    expect(stats.sourceLabel).toBe('Hamlet');
    expect(stats.rows.map(r => [r.name, r.count])).toEqual([['HAMLET', 3], ['OPHÉLIE', 1]]);
  });

  it('temps de parole par groupe, le plus bavard d’abord, sans groupe à la fin ; rien quand aucune fiche n’a de groupe', async () => {
    const app = FakeApp.with({ ...SPLIT, 'H/Personnages/HAMLET.md': '---\npersonnage: HAMLET\ngroupe: La cour\n---\n' });

    const stats = await loadStats(app as never, app.file('H/index.md') as never, settings, 0);

    expect(stats.groups?.map(g => [g.group, g.words, g.pct, g.width, g.hue])).toEqual([
      ['La cour', 6, 75, 100, hueFor('La cour')],
      [null, 2, 25, 33, null],
    ]);
    expect((await loadStats(app as never, app.file('H/index.md') as never, { ...settings, characterColors: false }, 0)).groups?.[0].hue).toBeNull();
    const plain = FakeApp.with(SPLIT);
    expect((await loadStats(plain as never, plain.file('H/index.md') as never, settings, 0)).groups).toEqual([]);
  });

  it('temps de parole par comédien selon l’hypothèse choisie, la page active l’emportant ; rien sans répartition', async () => {
    const app = FakeApp.with({
      ...SPLIT,
      'H/Carnet/Répartition des rôles.md': '---\nHAMLET: Camille\n---\n',
      'H/Carnet/Répartition des rôles 2.md': '---\nHAMLET: Marc\nOPHÉLIE: Marc\n---\n',
    });
    const from = app.file('H/index.md') as never;

    const first = (await loadStats(app as never, from, settings, 0)).casting;
    expect(first?.page).toBe('H/Carnet/Répartition des rôles.md');
    expect(first?.pages.map(p => p.name)).toEqual(['Répartition des rôles', 'Répartition des rôles 2']);
    expect(first?.actors.map(a => [a.actor, a.roles, a.replies, a.words, a.pct, a.width])).toEqual([
      ['Camille', ['HAMLET'], 3, 6, 75, 100],
      [null, ['OPHÉLIE'], 1, 2, 25, 33],
    ]);

    const chosen = (await loadStats(app as never, from, settings, 0, 'H/Carnet/Répartition des rôles 2.md')).casting;
    expect(chosen?.actors.map(a => [a.actor, a.roles, a.pct])).toEqual([['Marc', ['HAMLET', 'OPHÉLIE'], 100]]);

    const active = (await loadStats(app as never, app.file('H/Carnet/Répartition des rôles 2.md') as never, settings, 0, null)).casting;
    expect(active?.page).toBe('H/Carnet/Répartition des rôles 2.md');

    const plain = FakeApp.with(SPLIT);
    expect((await loadStats(plain as never, plain.file('H/index.md') as never, settings, 0)).casting).toBeUndefined();
  });

  it('aucune réplique : le dit et rappelle la syntaxe', async () => {
    const app = FakeApp.with({ 'Note.md': 'Du texte.' });
    const stats = await loadStats(app as never, app.file('Note.md') as never, settings, 0);
    expect(stats.message).toBe('Aucune réplique trouvée. Utilisez **NOM :** pour marquer les répliques.');
    expect(stats.sourceLabel).toBe('Note');
  });

  it('écriture : mots du jour, objectif et sept jours dont la hauteur est rapportée au plus grand', async () => {
    const day = new Date().toISOString().slice(0, 10);
    const stats = await loadStats(new FakeApp() as never, null, { ...settings, dailyWordGoal: 200, writingLog: { [day]: 100 } }, 100);

    expect(stats.writing?.today).toBe(100);
    expect(stats.writing?.goal).toBe(200);
    expect(stats.writing?.days).toHaveLength(7);
    expect(stats.writing?.days.at(-1)).toMatchObject({ words: 100, height: 50 });
  });
});

describe('loadPresence', () => {
  it('pièce découpée : une colonne par scène, groupées par acte, et les personnages déclarés en tête', async () => {
    const app = FakeApp.with(SPLIT);

    const { data, scenes, scope } = await loadPresence(app as never, app.file('H/Acte I/Scène 2 - Salle.md') as never, false);

    expect(data.title).toBe('Hamlet');
    expect(scope).toBe('H/');
    expect(data.scenes.map(s => [s.short, s.title, s.replies])).toEqual([
      ['1', 'Acte I › Scène 1 - Terrasse', 2],
      ['2', 'Acte I › Scène 2 - Salle', 1],
      ['1', 'Acte II › Scène 1 - Couloir', 1],
    ]);
    expect(data.acts).toEqual([{ title: 'Acte I', span: 2 }, { title: 'Acte II', span: 1 }]);
    expect(data.rows.map(r => [r.name, r.replies, r.total, r.hue])).toEqual([
      ['HAMLET', [2, 0, 1], 3, null],
      ['HORATIO', [0, 0, 0], 0, null],
      ['OPHÉLIE', [0, 1, 0], 1, null],
    ]);
    expect(scenes.map(s => [s.file.path, s.line])).toEqual([
      ['H/Acte I/Scène 1 - Terrasse.md', null],
      ['H/Acte I/Scène 2 - Salle.md', null],
      ['H/Acte II/Scène 1 - Couloir.md', null],
    ]);
  });

  it('pièce découpée sans titre ### : le nom du fichier donne le titre de la scène', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n',
      'P/Acte I/Scène 1 - Le quai.md': '**A :** Oui.',
    });

    const { data } = await loadPresence(app as never, app.file('P/Acte I/Scène 1 - Le quai.md') as never, false);

    expect(data.scenes.map(s => s.title)).toEqual(['Acte I › Scène 1 - Le quai']);
  });

  it('fichier seul : les scènes viennent des titres ###, avec leur ligne', async () => {
    const app = FakeApp.with({ 'P/Pièce.md': SINGLE });

    const { data, scenes, scope } = await loadPresence(app as never, app.file('P/Pièce.md') as never, true);

    expect(data.title).toBe('Pièce');
    expect(scope).toBe('');
    expect(data.scenes.map(s => s.title)).toEqual(['Acte I › Scène 1 - Le quai', 'Acte I › Scène 2 - La nuit']);
    expect(scenes.map(s => s.line)).toEqual([4, 12]);
    expect(data.rows[0].hue).toEqual(expect.any(Number));
  });

  it('sans scène ### : le dit', async () => {
    const app = FakeApp.with({ 'Note.md': '**A :** b' });
    const { data } = await loadPresence(app as never, app.file('Note.md') as never, false);
    expect(data.message).toBe('Aucune scène (###) dans cette pièce.');
  });
});

describe('loadVersionDiff', () => {
  it('compte les lignes ajoutées et supprimées depuis la version', async () => {
    const app = FakeApp.with({
      'P/Pièce.md': '# Pièce\n\n**A :** un\n**A :** trois\n',
      'P/Pièce - Versions/v1.md': '---\nversion: "Premier jet"\ndate: 2026-11-30T10:00:00.000Z\n---\n\n# Pièce\n\n**A :** un\n**A :** deux\n',
    });

    const diff = await loadVersionDiff(app as never, 'P/Pièce.md', 'P/Pièce - Versions/v1.md');

    expect(diff.label).toBe('Premier jet');
    expect(diff.date).not.toBe('');
    expect([diff.added, diff.removed]).toEqual([1, 1]);
  });

  it('pièce ou version disparue : le dit', async () => {
    const diff = await loadVersionDiff(new FakeApp() as never, 'absent.md', 'v.md');
    expect(diff.message).toBe('Pièce ou version introuvable.');
  });
});
