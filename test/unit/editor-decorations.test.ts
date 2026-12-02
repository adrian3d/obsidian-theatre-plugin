import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorState } from '@codemirror/state';
import { EditorView, ViewPlugin } from '@codemirror/view';
import { FakeApp } from '../obsidian/fake-app';
import { editorInfoField } from '../obsidian/index';
import { theatreDecorations } from '../../src/editor/decorations';
import { CharacterIndex } from '../../src/characters';
import { CharacterHues } from '../../src/character-hues';
import { hueFor } from '../../src/cast';
import { DEFAULT_SETTINGS, type TheatreSettings } from '../../src/types';

interface Deco { line: number; text: string; class: string; title?: string; style?: string }

const views: EditorView[] = [];
afterEach(() => { views.splice(0).forEach(v => v.destroy()); });

const mount = (doc: string, settings: Partial<TheatreSettings> = {}, path?: string) => {
  const app = FakeApp.with(path ? { [path]: doc } : {});
  const s = { ...DEFAULT_SETTINGS, ...settings };
  const plugin = { app, settings: s, characters: new CharacterIndex(app as never, () => s), hues: new CharacterHues(app as never) };
  const extension = theatreDecorations(plugin as never);
  const view = new EditorView({
    state: EditorState.create({
      doc,
      extensions: [extension, ...(path ? [editorInfoField.init(() => ({ file: app.file(path) }))] : [])],
    }),
    parent: document.body,
  });
  views.push(view);
  return { view, extension: extension as ViewPlugin<{ decorations: import('@codemirror/view').DecorationSet }> };
};

const decorations = ({ view, extension }: ReturnType<typeof mount>): Deco[] => {
  const out: Deco[] = [];
  view.plugin(extension)!.decorations.between(0, view.state.doc.length, (from, to, value) => {
    const spec = value.spec as { class: string; attributes?: { title?: string; style?: string } };
    out.push({
      line: view.state.doc.lineAt(from).number,
      text: view.state.doc.sliceString(from, to),
      class: spec.class,
      ...(spec.attributes?.title ? { title: spec.attributes.title } : {}),
      ...(spec.attributes?.style ? { style: spec.attributes.style } : {}),
    });
  });
  return out;
};

const PLAY = [
  '**HAMLET :** Être,',
  'ou ne pas être.',
  '*(il hésite)*',
  '',
  '*Ophélie entre.*',
  '',
  '**OPHÉLIE :** Seigneur.',
  '',
  'HORATIO : mal écrit.',
].join('\n');

describe('décorations de l’éditeur', () => {
  it('habille répliques, suites et didascalies, colore les noms et signale une réplique mal formée', () => {
    const mounted = mount(PLAY);

    expect(decorations(mounted)).toEqual([
      { line: 1, text: '', class: 'theatre-line-replique' },
      { line: 1, text: '**HAMLET :**', class: 'theatre-name theatre-colored', style: `--theatre-hue: ${hueFor('HAMLET')}` },
      { line: 2, text: '', class: 'theatre-line-suite' },
      { line: 3, text: '', class: 'theatre-line-didascalie' },
      { line: 5, text: '', class: 'theatre-line-didascalie' },
      { line: 7, text: '', class: 'theatre-line-replique' },
      { line: 7, text: '**OPHÉLIE :**', class: 'theatre-name theatre-colored', style: `--theatre-hue: ${hueFor('OPHÉLIE')}` },
      {
        line: 9, text: 'HORATIO :', class: 'theatre-lint theatre-lint-malformed',
        title: 'Réplique non reconnue : le nom doit être en gras (**NOM :**).',
      },
    ]);
  });

  it('sans couleurs, garde la classe du nom sans teinte ; sans mise en forme, ne garde que les vérifications', () => {
    const plain = decorations(mount(PLAY, { characterColors: false }));
    const lintOnly = decorations(mount(PLAY, { editorFormatting: false }));

    expect(plain.filter(d => d.class.startsWith('theatre-name')).map(d => [d.class, d.style])).toEqual([
      ['theatre-name', undefined], ['theatre-name', undefined],
    ]);
    expect(lintOnly.map(d => d.class)).toEqual(['theatre-lint theatre-lint-malformed']);
  });

  it('ne signale rien hors d’un document de théâtre ou vérifications désactivées', () => {
    const note = decorations(mount('**Note :** à relire.\n\nHORATIO : mal écrit.'));
    const noLint = decorations(mount(PLAY, { lint: false }));

    expect(note.map(d => d.class)).toEqual(['theatre-line-replique', 'theatre-name theatre-colored']);
    expect(noLint.some(d => d.class.includes('lint'))).toBe(false);
  });

  it('signale, après le calcul différé de la distribution, un nom proche d’un personnage déclaré', async () => {
    const doc = '---\npersonnages:\n  - HAMLET\n---\n# Hamlet\n\n**HAMLET :** Être.\n**HAMLTE :** Ou ne pas être.';
    const mounted = mount(doc, {}, 'Hamlet.md');

    await vi.waitFor(() => expect(decorations(mounted).filter(d => d.class.includes('lint'))).toHaveLength(1), { timeout: 2000 });

    expect(decorations(mounted).find(d => d.class.includes('lint'))).toEqual({
      line: 8,
      text: '**HAMLTE :**',
      class: 'theatre-name theatre-colored theatre-lint theatre-lint-typo',
      style: `--theatre-hue: ${hueFor('HAMLTE')}`,
      title: 'Faute de frappe ? Personnage proche : HAMLET. Clic droit → « Renommer le personnage » pour corriger dans toute la pièce.',
    });
  });
});
