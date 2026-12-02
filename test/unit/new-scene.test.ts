import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { createScene, sceneMarkdown, sceneToFollow, suggestSceneName } from '../../src/new-scene';

describe('sceneMarkdown', () => {
  it('titre, didascalie d’ouverture et première réplique', () => {
    expect(sceneMarkdown({ name: 'Scène 3 - Le bal', stage: 'La nuit.', character: 'HAMLET' }))
      .toBe('### Scène 3 - Le bal\n\n*La nuit.*\n\n**HAMLET :** ');
  });

  it('sans didascalie ni personnage : le titre seul', () => {
    expect(sceneMarkdown({ name: 'Scène 1', stage: '', character: '' })).toBe('### Scène 1\n\n');
  });
});

describe('suggestSceneName', () => {
  it('propose le numéro qui suit le plus grand : Scène 1, Scène 4 → « Scène 5 »', () => {
    const app = FakeApp.with({ 'P/A/Scène 1 - X.md': '', 'P/A/Scène 4 - Y.md': '', 'P/A/Notes.md': '' });
    expect(suggestSceneName(app.folder('P/A') as never)).toBe('Scène 5');
  });

  it('dossier sans scène numérotée → « Scène 1 »', () => {
    const app = FakeApp.with({ 'P/A/Notes.md': '' });
    expect(suggestSceneName(app.folder('P/A') as never)).toBe('Scène 1');
  });
});

describe('sceneToFollow', () => {
  const files = { 'P/A/Scène 1 - X.md': '', 'P/A/Scène 2 - Y.md': '', 'P/A/Scène 3 - Z.md': '' };

  it('scène active suivie d’autres scènes : elle et le numéro de la nouvelle', () => {
    const app = FakeApp.with(files);
    app.workspace.activeFile = app.file('P/A/Scène 2 - Y.md') as never;
    expect(sceneToFollow(app as never, app.folder('P/A') as never))
      .toEqual({ file: app.file('P/A/Scène 2 - Y.md'), number: 3 });
  });

  it('dernière scène, ou scène d’un autre dossier : rien', () => {
    const app = FakeApp.with({ ...files, 'Q/Scène 1.md': '' });
    app.workspace.activeFile = app.file('P/A/Scène 3 - Z.md') as never;
    expect(sceneToFollow(app as never, app.folder('P/A') as never)).toBeNull();
    app.workspace.activeFile = app.file('Q/Scène 1.md') as never;
    expect(sceneToFollow(app as never, app.folder('P/A') as never)).toBeNull();
  });
});

describe('createScene', () => {
  it('crée la scène à la fin du dossier et met à jour l’index de la pièce', async () => {
    const app = FakeApp.with({
      'P/index.md': '# Pièce\n\n## A\n\n- [[Scène 1 - X]]\n',
      'P/A/Scène 1 - X.md': '### Scène 1 - X\n',
    });

    const file = await createScene(app as never, app.folder('P/A') as never,
      { name: 'Scène 2 - Y', stage: '', character: 'ALICE', insertAfter: false }, null);

    expect(file.path).toBe('P/A/Scène 2 - Y.md');
    expect(app.vault.text('P/A/Scène 2 - Y.md')).toBe('### Scène 2 - Y\n\n**ALICE :** ');
    expect(app.vault.text('P/index.md')).toContain('- [[Scène 2 - Y]]');
  });

  it('insérée après la scène 1 : les suivantes sont décalées et le nom reçoit le numéro 2', async () => {
    const app = FakeApp.with({
      'P/index.md': '# Pièce\n\n## A\n',
      'P/A/Scène 1 - X.md': '### Scène 1 - X\n',
      'P/A/Scène 2 - Y.md': '### Scène 2 - Y\n',
    });
    const after = { file: app.file('P/A/Scène 1 - X.md'), number: 2 };

    const file = await createScene(app as never, app.folder('P/A') as never,
      { name: 'Le bal', stage: '', character: '', insertAfter: true }, after as never);

    expect(file.path).toBe('P/A/Scène 2 - Le bal.md');
    expect(app.paths().filter(p => p.startsWith('P/A/'))).toEqual(
      expect.arrayContaining(['P/A/Scène 1 - X.md', 'P/A/Scène 2 - Le bal.md', 'P/A/Scène 3 - Y.md']));
  });

  it('nom déjà pris : suffixe « (nouveau) »', async () => {
    const app = FakeApp.with({ 'Notes/Scène 1.md': 'ancien' });
    const file = await createScene(app as never, app.folder('Notes') as never,
      { name: 'Scène 1', stage: '', character: '', insertAfter: false }, null);
    expect(file.path).toBe('Notes/Scène 1 (nouveau).md');
  });
});
