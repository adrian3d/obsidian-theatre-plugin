import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { FakeEditor } from '../obsidian/fake-editor';
import { loadPlayNotes } from '../../src/notes-query';
import { insertNote } from '../../src/editor-commands';

describe('loadPlayNotes', () => {
  it('pièce découpée : les notes de chaque scène, sous « Acte › Scène », avec leur ligne', async () => {
    const app = FakeApp.with({
      'P/index.md': '# La Pièce\n',
      'P/Acte I/Scène 1.md': '### Scène 1\n\n**A :** Oui. %% trop sec %%',
      'P/Acte I/Scène 2.md': '### Scène 2\n\n**B :** Non.',
      'P/Acte II/Scène 1.md': '---\nstatut: brouillon\n---\n### Scène 1\n\n> [!todo] Écrire la fin',
    });

    const data = await loadPlayNotes(app as never, app.file('P/index.md') as never);

    expect(data.title).toBe('La Pièce');
    expect(data.total).toBe(2);
    expect(data.groups.map(g => [g.label, g.file, g.notes])).toEqual([
      ['Acte I › Scène 1', 'P/Acte I/Scène 1.md', [{ line: 2, kind: 'comment', text: 'trop sec' }]],
      ['Acte II › Scène 1', 'P/Acte II/Scène 1.md', [{ line: 5, kind: 'todo', text: 'Écrire la fin' }]],
    ]);
  });

  it('pièce découpée sans titre ### : le nom du fichier identifie la scène', async () => {
    const app = FakeApp.with({
      'P/index.md': '# La Pièce\n',
      'P/Acte I/Scène 1 - Le quai.md': '**A :** Oui. %% à revoir %%',
    });

    const data = await loadPlayNotes(app as never, app.file('P/index.md') as never);

    expect(data.groups.map(g => g.label)).toEqual(['Acte I › Scène 1 - Le quai']);
  });

  it('fichier seul : regroupe les notes sous l’acte et la scène qui les précèdent', async () => {
    const app = FakeApp.with({
      'Pièce.md': '# Pièce\n%% avant tout %%\n## Acte I\n### Scène 1\n**A :** Oui. %% à revoir %%\n### Scène 2\n> [!question] Qui parle ?',
    });

    const data = await loadPlayNotes(app as never, app.file('Pièce.md') as never);

    expect(data.groups.map(g => [g.label, g.notes.map(n => [n.line, n.text])])).toEqual([
      ['Pièce', [[1, 'avant tout']]],
      ['Acte I › Scène 1', [[4, 'à revoir']]],
      ['Acte I › Scène 2', [[6, 'Qui parle ?']]],
    ]);
    expect(data.groups.every(g => g.file === 'Pièce.md')).toBe(true);
  });

  it('sans note : le dit', async () => {
    const app = FakeApp.with({ 'Pièce.md': '# Pièce\n\n**A :** Oui.' });
    const data = await loadPlayNotes(app as never, app.file('Pièce.md') as never);
    expect(data.total).toBe(0);
    expect(data.message).toBe('Aucune note dans cette pièce. Écrivez-en avec %% … %% ou un encadré > [!note].');
  });
});

describe('insertNote', () => {
  it('encadre la sélection en commentaire', () => {
    const editor = FakeEditor.at('**A :** [Oui.]');
    insertNote(editor as never);
    expect(editor.getValue()).toBe('**A :** %% Oui. %%');
  });

  it('sans sélection, ouvre un commentaire au curseur', () => {
    const editor = FakeEditor.at('**A :** Oui. |');
    insertNote(editor as never);
    expect(editor.marked()).toBe('**A :** Oui. %% | %%');
  });
});
