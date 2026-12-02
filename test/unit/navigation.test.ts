import { beforeEach, describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { openMarkdownView } from '../obsidian/fake-editor';
import { notices } from '../obsidian/index';
import { SceneSuggestModal, openTarget, sceneTargets, stepScene } from '../../src/navigation';

const SINGLE = [
  '---', 'titre: x', '---',
  '# Hamlet',
  '### Prologue',
  '## Acte I',
  '### Scène 1',
  'texte',
  '### Scène 2',
  '## Acte II',
  '### Scène 1',
].join('\n');

const split = () => FakeApp.with({
  'P/index.md': '# P',
  'P/Acte I/Scène 1.md': '', 'P/Acte I/Scène 2.md': '', 'P/Acte II/Scène 1.md': '', 'P/Prologue.md': '',
});

const brief = (t: { label: string; line: number | null; isScene: boolean; file: { path: string } }) =>
  [t.label, t.line ?? t.file.path, t.isScene];

beforeEach(() => { notices.length = 0; });

describe('sceneTargets', () => {
  it('liste actes et scènes d’un fichier unique avec leur ligne, hors frontmatter', () => {
    const app = FakeApp.with({ 'Hamlet.md': SINGLE });

    expect(sceneTargets(app as never, app.file('Hamlet.md') as never, SINGLE).map(brief)).toEqual([
      ['Prologue', 4, true],
      ['Acte I', 5, false],
      ['Acte I › Scène 1', 6, true],
      ['Acte I › Scène 2', 8, true],
      ['Acte II', 9, false],
      ['Acte II › Scène 1', 10, true],
    ]);
  });

  it('liste les fichiers de scène d’une pièce découpée, le prologue en tête, préfixés par leur acte', () => {
    const app = split();

    expect(sceneTargets(app as never, app.file('P/Prologue.md') as never, null).map(brief)).toEqual([
      ['Prologue', 'P/Prologue.md', true],
      ['Acte I › Scène 1', 'P/Acte I/Scène 1.md', true],
      ['Acte I › Scène 2', 'P/Acte I/Scène 2.md', true],
      ['Acte II › Scène 1', 'P/Acte II/Scène 1.md', true],
    ]);
  });

  it('ne liste rien pour un fichier unique sans contenu', () => {
    const app = FakeApp.with({ 'Hamlet.md': SINGLE });

    expect(sceneTargets(app as never, app.file('Hamlet.md') as never, null)).toEqual([]);
  });
});

describe('stepScene dans un fichier unique', () => {
  const setup = (line: number, mode: 'source' | 'preview' = 'source') => {
    const app = FakeApp.with({ 'Hamlet.md': SINGLE });
    const view = openMarkdownView(app, app.file('Hamlet.md'), SINGLE, { active: true, mode });
    view.editor.setCursor({ line, ch: 0 });
    view.currentMode.scroll = line;
    return { app, view };
  };

  it('place le curseur sur le titre de la scène suivante ou précédente', async () => {
    const next = setup(7);
    const previous = setup(7);

    await stepScene(next.app as never, next.view as never, 1);
    await stepScene(previous.app as never, previous.view as never, -1);

    expect(next.view.editor.getCursor()).toEqual({ line: 8, ch: 0 });
    expect(previous.view.editor.getCursor()).toEqual({ line: 4, ch: 0 });
  });

  it('en mode lecture, part du haut de la page et fait défiler', async () => {
    const { app, view } = setup(8, 'preview');

    await stepScene(app as never, view as never, 1);

    expect(view.currentMode.scroll).toBe(10);
  });

  it('avant la première scène, Suivante va à la première et Précédente prévient', async () => {
    const next = setup(3);
    const previous = setup(3);

    await stepScene(next.app as never, next.view as never, 1);
    await stepScene(previous.app as never, previous.view as never, -1);

    expect(next.view.editor.getCursor()).toEqual({ line: 4, ch: 0 });
    expect(notices.map(n => n.message)).toEqual(['Première scène.']);
  });

  it('prévient à la dernière scène et quand il n’y en a aucune', async () => {
    const { app, view } = setup(10);
    const empty = FakeApp.with({ 'Note.md': 'texte' });
    const emptyView = openMarkdownView(empty, empty.file('Note.md'), 'texte', { active: true });

    await stepScene(app as never, view as never, 1);
    await stepScene(empty as never, emptyView as never, 1);

    expect(notices.map(n => n.message)).toEqual(['Dernière scène.', 'Aucune scène trouvée.']);
  });
});

describe('stepScene dans une pièce découpée', () => {
  it('ouvre le fichier de la scène suivante ou précédente', async () => {
    const app = split();
    const view = openMarkdownView(app, app.file('P/Acte I/Scène 2.md'), '', { active: true });

    await stepScene(app as never, view as never, 1);
    expect(app.workspace.getActiveFile()).toBe(app.file('P/Acte II/Scène 1.md'));

    await stepScene(app as never, view as never, -1);
    expect(app.workspace.getActiveFile()).toBe(app.file('P/Acte I/Scène 1.md'));
  });

  it('depuis index.md, Suivante ouvre la première scène (le prologue) et Précédente prévient', async () => {
    const app = split();
    const view = openMarkdownView(app, app.file('P/index.md'), '# P', { active: true });

    await stepScene(app as never, view as never, -1);
    await stepScene(app as never, view as never, 1);

    expect(notices.map(n => n.message)).toEqual(['Première scène.']);
    expect(app.workspace.getActiveFile()).toBe(app.file('P/Prologue.md'));
  });
});

describe('openTarget et SceneSuggestModal', () => {
  it('n’agit pas sur un éditeur actif ouvert sur un autre fichier', async () => {
    const app = FakeApp.with({ 'Hamlet.md': SINGLE, 'Autre.md': '' });
    const view = openMarkdownView(app, app.file('Autre.md'), '', { active: true });

    await openTarget(app as never, { label: 'Scène 1', file: app.file('Hamlet.md') as never, line: 6, isScene: true });

    expect(view.editor.getCursor()).toEqual({ line: 0, ch: 0 });
  });

  it('affiche le libellé de chaque cible et y va au choix', async () => {
    const app = split();
    const targets = sceneTargets(app as never, app.file('P/index.md') as never, null);
    const modal = new SceneSuggestModal(app as never, targets);

    modal.onChooseItem(modal.getItems()[3]);
    await Promise.resolve();

    expect(modal.getItems().map(t => modal.getItemText(t))).toEqual(['Prologue', 'Acte I › Scène 1', 'Acte I › Scène 2', 'Acte II › Scène 1']);
    expect(app.workspace.getActiveFile()).toBe(app.file('P/Acte II/Scène 1.md'));
  });
});
