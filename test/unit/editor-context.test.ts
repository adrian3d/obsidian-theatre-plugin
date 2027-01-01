import { describe, expect, it, vi } from 'vitest';
import { EditorState, Text } from '@codemirror/state';
import { FakeApp } from '../obsidian/fake-app';
import { editorInfoField } from '../obsidian/index';
import { frontmatterEnd, invalidateEditorContextCache, isTheatreDoc, lineKinds } from '../../src/editor/context';

const doc = (...lines: string[]) => Text.of(lines);

const state = (text: string, file?: unknown) => EditorState.create({
  doc: text,
  extensions: file ? [editorInfoField.init(() => ({ file }))] : [],
});

describe('frontmatterEnd', () => {
  it('donne la ligne (1-based) qui ferme le frontmatter, par --- ou ...', () => {
    expect(frontmatterEnd(doc('---', 'a: 1', '---', 'texte'))).toBe(3);
    expect(frontmatterEnd(doc('---', 'a: 1', '...', 'texte'))).toBe(3);
  });

  it('renvoie 0 sans frontmatter, s’il n’est pas fermé ou si le document n’a qu’une ligne', () => {
    expect(frontmatterEnd(doc('texte', '---'))).toBe(0);
    expect(frontmatterEnd(doc('---', 'a: 1'))).toBe(0);
    expect(frontmatterEnd(doc('---'))).toBe(0);
  });
});

describe('lineKinds', () => {
  const play = doc(
    '---', 'personnages: []', '---',
    '**HAMLET :** Être,',
    'ou ne pas être.',
    '*(il hésite)*',
    'Voilà.',
    '',
    'Texte libre.',
  );

  it('remonte au début du paragraphe pour reconnaître une suite de réplique, même après une didascalie collée', () => {
    expect(lineKinds(play, 5, 7)).toEqual(['continuation', 'stage', 'continuation']);
  });

  it('marque les lignes du frontmatter et repart à zéro après une ligne vide', () => {
    expect(lineKinds(play, 1, 4)).toEqual(['frontmatter', 'frontmatter', 'frontmatter', 'character']);
    expect(lineKinds(play, 9, 9)).toEqual(['text']);
  });

  it('borne la remontée à 200 lignes : au-delà, une suite de réplique est vue comme du texte', () => {
    const long = doc('**A :** début', ...Array.from({ length: 250 }, () => 'vers'));

    expect(lineKinds(long, 200, 200)).toEqual(['continuation']);
    expect(lineKinds(long, 251, 251)).toEqual(['text']);
  });
});

describe('isTheatreDoc', () => {
  const app = FakeApp.with({
    'Hamlet/index.md': '# Hamlet',
    'Hamlet/Acte I/Scène 1.md': '',
    'Notes/a.md': '', 'Notes/b.md': '',
  });

  it('reconnaît une distribution personnages: dans le frontmatter', () => {
    expect(isTheatreDoc(app as never, state('---\npersonnages:\n  - A\n---\nRien.'))).toBe(true);
  });

  it('ignore personnages: hors du frontmatter, ou indenté', () => {
    expect(isTheatreDoc(app as never, state('personnages:\n**A :** a'))).toBe(false);
    expect(isTheatreDoc(app as never, state('---\n  personnages:\n---\n'))).toBe(false);
  });

  it('reconnaît deux répliques, mais pas une seule ni celles du frontmatter', () => {
    expect(isTheatreDoc(app as never, state('**A :** a\n\n  **B :** b'))).toBe(true);
    expect(isTheatreDoc(app as never, state('**Note :** à relire'))).toBe(false);
    expect(isTheatreDoc(app as never, state('---\nx: "**A :** a"\n---\n**B :** b'))).toBe(false);
  });

  it('reconnaît une scène d’une pièce indexée, même vide, mais pas d’un dossier deviné par heuristique', () => {
    expect(isTheatreDoc(app as never, state('', app.file('Hamlet/Acte I/Scène 1.md')))).toBe(true);
    expect(isTheatreDoc(app as never, state('', app.file('Notes/a.md')))).toBe(false);
  });

  it('mémore la détection pour le même document et la recalcule après invalidation', () => {
    const localApp = FakeApp.with({
      'Hamlet/index.md': '# Hamlet',
      'Hamlet/Acte I/Scène 1.md': '',
    });
    const current = state('', localApp.file('Hamlet/Acte I/Scène 1.md'));

    expect(isTheatreDoc(localApp as never, current)).toBe(true);
    const cache = vi.spyOn(localApp.metadataCache, 'getFileCache');
    expect(isTheatreDoc(localApp as never, current)).toBe(true);
    expect(cache).not.toHaveBeenCalled();

    invalidateEditorContextCache();
    expect(isTheatreDoc(localApp as never, current)).toBe(true);
    expect(cache).toHaveBeenCalled();
  });
});
