import { afterEach, describe, expect, it } from 'vitest';
import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView, runScopeHandlers } from '@codemirror/view';
import { FakeApp } from '../obsidian/fake-app';
import { theatreKeymap } from '../../src/editor/keymap';

const views: EditorView[] = [];
afterEach(() => { views.splice(0).forEach(v => v.destroy()); });

const plugin = { app: new FakeApp() } as never;

/** `|` marque le curseur. */
const editor = (marked: string, selection?: EditorSelection) => {
  const at = marked.indexOf('|');
  const view = new EditorView({
    state: EditorState.create({
      doc: marked.replace('|', ''),
      selection: selection ?? { anchor: at },
      extensions: [EditorState.allowMultipleSelections.of(true), theatreKeymap(plugin)],
    }),
    parent: document.body,
  });
  views.push(view);
  return view;
};

const press = (view: EditorView, key: string, shiftKey = false) =>
  runScopeHandlers(view, new KeyboardEvent('keydown', { key, shiftKey }), 'editor');

const marked = (view: EditorView) => {
  const { doc, selection } = view.state;
  return doc.sliceString(0, selection.main.head) + '|' + doc.sliceString(selection.main.head);
};

const PLAY = '**A :** Un.\n**B :** Deux.\n';

describe('Entrée', () => {
  it('en fin de réplique, saute une ligne et ouvre une nouvelle étiquette **', () => {
    const view = editor(`${PLAY}**B :** Salut.|`);

    expect(press(view, 'Enter')).toBe(true);
    expect(marked(view)).toBe(`${PLAY}**B :** Salut.\n\n**|`);
  });

  it('en fin de suite de réplique et de didascalie, fait de même', () => {
    const verse = editor(`${PLAY}**B :** Salut,\nmon ami.|`);
    const stage = editor(`${PLAY}\n*Il sort.*|`);

    expect(press(verse, 'Enter')).toBe(true);
    expect(press(stage, 'Enter')).toBe(true);
    expect(marked(verse)).toBe(`${PLAY}**B :** Salut,\nmon ami.\n\n**|`);
    expect(marked(stage)).toBe(`${PLAY}\n*Il sort.*\n\n**|`);
  });

  it('après un nom seul, passe simplement à la ligne pour écrire le texte en vers', () => {
    const view = editor(`${PLAY}**HAMLET :**|`);

    expect(press(view, 'Enter')).toBe(true);
    expect(marked(view)).toBe(`${PLAY}**HAMLET :**\n|`);
  });

  it('sur un ** laissé vide, vide la ligne pour sortir des répliques', () => {
    const view = editor(`${PLAY}**B :** b\n\n  **|`);

    expect(press(view, 'Enter')).toBe(true);
    expect(marked(view)).toBe(`${PLAY}**B :** b\n\n|`);
  });

  it('laisse faire Obsidian au milieu d’une ligne, sur du texte, avec plusieurs curseurs ou une sélection', () => {
    const middle = editor(`${PLAY}**B :** Sa|lut.`);
    const text   = editor(`${PLAY}\nTexte libre.|`);
    const multi  = editor(`${PLAY}**C :** c`, EditorSelection.create([EditorSelection.cursor(5), EditorSelection.cursor(35)]));
    const range  = editor(`${PLAY}**C :** c`, EditorSelection.single(26, 35));

    expect([press(middle, 'Enter'), press(text, 'Enter'), press(multi, 'Enter'), press(range, 'Enter')]).toEqual([false, false, false, false]);
    expect(middle.state.doc.toString()).toBe(`${PLAY}**B :** Salut.`);
  });

  it('ne fait rien hors d’un document de théâtre, même sur un ** vide', () => {
    const reply = editor('**Note :** à relire.|');
    const stars = editor('**|');

    expect(press(reply, 'Enter')).toBe(false);
    expect(press(stars, 'Enter')).toBe(false);
  });
});

describe('Maj+Entrée', () => {
  it('en fin de réplique ou de suite, ajoute un vers à la même réplique', () => {
    const view = editor(`${PLAY}**B :** Salut,|`);

    expect(press(view, 'Enter', true)).toBe(true);
    expect(marked(view)).toBe(`${PLAY}**B :** Salut,\n|`);
  });

  it('ne fait rien sur une didascalie, au milieu d’une ligne ou hors d’un document de théâtre', () => {
    expect(press(editor(`${PLAY}\n*Il sort.*|`), 'Enter', true)).toBe(false);
    expect(press(editor(`${PLAY}**B :** Sa|lut,`), 'Enter', true)).toBe(false);
    expect(press(editor('**A :** seul|'), 'Enter', true)).toBe(false);
  });
});
