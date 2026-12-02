import { afterEach, describe, expect, it } from 'vitest';
import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { FakeApp } from '../obsidian/fake-app';
import { frenchQuotes } from '../../src/editor/quotes';

const NBSP = String.fromCharCode(0xa0);
const PLAY = '**A :** Un.\n**B :** Deux.\n';

const views: EditorView[] = [];
afterEach(() => { views.splice(0).forEach(v => v.destroy()); });

const editor = (doc: string, selection: EditorSelection) => {
  const view = new EditorView({
    state: EditorState.create({ doc, selection, extensions: frenchQuotes({ app: new FakeApp() } as never) }),
    parent: document.body,
  });
  views.push(view);
  return view;
};

/** Frappe `text` comme le ferait le navigateur : les gestionnaires de saisie passent d’abord. */
const type = (view: EditorView, text: string) => {
  const { from, to } = view.state.selection.main;
  const insert = () => view.state.update({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } });
  const handled = view.state.facet(EditorView.inputHandler).some(h => h(view, from, to, text, insert));
  if (!handled) view.dispatch(insert());
  return handled;
};

const at = (marked: string) => {
  const pos = marked.indexOf('|');
  return editor(marked.replace('|', ''), EditorSelection.single(pos));
};

const text = (view: EditorView) => {
  const { doc, selection } = view.state;
  return doc.sliceString(0, selection.main.head) + '|' + doc.sliceString(selection.main.head);
};

describe('guillemets français', () => {
  it('ouvre « suivi d’une espace insécable', () => {
    const view = at(`${PLAY}**C :** Il dit |`);

    expect(type(view, '"')).toBe(true);
    expect(text(view)).toBe(`${PLAY}**C :** Il dit «${NBSP}|`);
  });

  it('ferme par une espace insécable et », en remplaçant l’espace qui précède', () => {
    const glued  = at(`${PLAY}**C :** «${NBSP}oui|`);
    const spaced = at(`${PLAY}**C :** «${NBSP}oui |`);

    type(glued, '"');
    type(spaced, '"');

    expect(text(glued)).toBe(`${PLAY}**C :** «${NBSP}oui${NBSP}»|`);
    expect(text(spaced)).toBe(`${PLAY}**C :** «${NBSP}oui${NBSP}»|`);
  });

  it('rouvre après un guillemet fermé sur la même ligne', () => {
    const view = at(`${PLAY}**C :** «${NBSP}a${NBSP}» puis |`);

    type(view, '"');

    expect(text(view)).toBe(`${PLAY}**C :** «${NBSP}a${NBSP}» puis «${NBSP}|`);
  });

  it('encadre une sélection en retirant ses espaces de bord', () => {
    const doc = `${PLAY}**C :** dit bonjour à tous`;
    const from = doc.indexOf(' bonjour');
    const view = editor(doc, EditorSelection.single(from, from + ' bonjour '.length));

    type(view, '"');

    expect(text(view)).toBe(`${PLAY}**C :** dit«${NBSP}bonjour${NBSP}»|à tous`);
  });

  it('laisse le " droit dans le frontmatter, hors d’un document de théâtre, et ignore les autres caractères', () => {
    const fm    = at(`---\npersonnages:\n  - A\ntitre: |\n---\n${PLAY}`);
    const plain = at('**Note :** dit |');
    const other = at(`${PLAY}|`);

    expect([type(fm, '"'), type(plain, '"'), type(other, "'")]).toEqual([false, false, false]);
    expect(text(plain)).toBe('**Note :** dit "|');
  });
});
