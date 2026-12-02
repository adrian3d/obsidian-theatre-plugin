import { describe, expect, it, vi } from 'vitest';
import { FakeEditor } from '../obsidian/fake-editor';
import { insertNumberedScene, insertStageDirection, renumberInEditor, replaceDocument } from '../../src/editor-commands';

describe('replaceDocument', () => {
  it('ne remplace que la portion qui diffère', () => {
    const editor = new FakeEditor('abc def');
    const replaceRange = vi.spyOn(editor, 'replaceRange');

    replaceDocument(editor as never, 'abc XYZ def');

    expect(replaceRange).toHaveBeenCalledWith('XYZ ', { line: 0, ch: 4 }, { line: 0, ch: 4 });
    expect(editor.getValue()).toBe('abc XYZ def');
  });

  it('remplace sur plusieurs lignes et ne touche à rien si le texte est identique', () => {
    const editor = new FakeEditor('un\ndeux\ntrois');
    const replaceRange = vi.spyOn(editor, 'replaceRange');

    replaceDocument(editor as never, 'un\ndeux\ntrois');
    expect(replaceRange).not.toHaveBeenCalled();

    replaceDocument(editor as never, 'un\nDEUX\ntrois');
    expect(replaceRange).toHaveBeenCalledWith('DEUX', { line: 1, ch: 0 }, { line: 1, ch: 4 });
  });
});

describe('renumberInEditor', () => {
  it('renumérote actes et scènes et renvoie le nombre de titres changés', () => {
    const editor = new FakeEditor('# Pièce\n## Acte I\n### Scène 1\n### Scène 3\n## Acte 3\n### Scène 1 - Fin');

    expect(renumberInEditor(editor as never)).toBe(2);
    expect(editor.getValue()).toBe('# Pièce\n## Acte I\n### Scène 1\n### Scène 2\n## Acte 2\n### Scène 1 - Fin');
  });

  it('garde la numérotation continue d’un acte à l’autre', () => {
    const editor = new FakeEditor('## Acte 1\n### Scène 1\n### Scène 2\n## Acte 2\n### Scène 4\n### Scène 9');

    expect(renumberInEditor(editor as never)).toBe(2);
    expect(editor.getValue()).toBe('## Acte 1\n### Scène 1\n### Scène 2\n## Acte 2\n### Scène 3\n### Scène 4');
  });

  it('ne touche à rien quand tout est en ordre', () => {
    const editor = new FakeEditor('### Scène 1\n### Scène 2');

    expect(renumberInEditor(editor as never)).toBe(0);
  });
});

describe('insertNumberedScene', () => {
  it('insère sous la ligne du curseur la scène suivante, entourée de lignes vides, et renumérote la suite', () => {
    const editor = FakeEditor.at('## Acte I\n### Scène 1\n**A :** a|\n### Scène 2\n**B :** b');

    insertNumberedScene(editor as never);

    expect(editor.marked()).toBe('## Acte I\n### Scène 1\n**A :** a\n\n### Scène 2\n\n|\n\n### Scène 3\n**B :** b');
  });

  it('sur une ligne vide, insère à sa place dans le style de la scène précédente', () => {
    const editor = FakeEditor.at('### Scène I - Le bal\n\n|\n');

    insertNumberedScene(editor as never);

    expect(editor.marked()).toBe('### Scène I - Le bal\n\n### Scène II\n\n|\n\n');
  });

  it('dans un fichier sans actes, garde le numéro de la première scène : « Scène 4.md » d’une pièce découpée', () => {
    const editor = FakeEditor.at('### Scène 4\n|');

    insertNumberedScene(editor as never);

    expect(editor.getValue()).toBe('### Scène 4\n\n### Scène 5\n\n\n');
  });

  it('dans un fichier sans actes, renumérote les scènes suivantes à partir de la première', () => {
    const editor = FakeEditor.at('### Scène 4\n|\n### Scène 5\n');

    insertNumberedScene(editor as never);

    expect(editor.getValue()).toBe('### Scène 4\n\n### Scène 5\n\n\n\n### Scène 6\n');
  });

  it('commence à la scène 1 sans scène précédente ni suivante', () => {
    const editor = FakeEditor.at('# Pièce|');

    insertNumberedScene(editor as never);

    expect(editor.marked()).toBe('# Pièce\n\n### Scène 1\n\n|');
  });
});

describe('insertStageDirection', () => {
  it('met la sélection en italique', () => {
    const editor = FakeEditor.at('**A :** [Il sort]');

    insertStageDirection(editor as never);

    expect(editor.getValue()).toBe('**A :** *Il sort*');
  });

  it('en fin de ligne non vide, ouvre une didascalie deux lignes plus bas', () => {
    const editor = FakeEditor.at('**A :** Bonjour.|\nsuite');

    insertStageDirection(editor as never);

    expect(editor.marked()).toBe('**A :** Bonjour.\n\n*|*\nsuite');
  });

  it('ailleurs, insère ** sur place, curseur entre les deux', () => {
    const middle = FakeEditor.at('**A :** Bon|jour.');
    const empty  = FakeEditor.at('|');

    insertStageDirection(middle as never);
    insertStageDirection(empty as never);

    expect(middle.marked()).toBe('**A :** Bon*|*jour.');
    expect(empty.marked()).toBe('*|*');
  });
});
