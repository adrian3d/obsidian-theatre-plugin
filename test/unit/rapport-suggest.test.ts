import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { FakeEditor } from '../obsidian/fake-editor';
import { RapportSuggest } from '../../src/rapport-suggest';
import { CharacterIndex } from '../../src/characters';
import { DEFAULT_SETTINGS } from '../../src/types';

const SCENE = '### Scène 1\n\n**MARTHE :** Viens.\n\n**PAUL :** Non.\n\n> [!rapport] MARTHE → PAUL : colère\n\n';

const setup = () => {
  const app = FakeApp.with({
    'P/index.md': '---\npersonnages:\n  - MARTHE\n  - PAUL\n  - ANSELME\n---\n# P\n',
    'P/Scène 1.md': SCENE,
  });
  const characters = new CharacterIndex(app as never, () => DEFAULT_SETTINGS);
  return { app, suggest: new RapportSuggest(app as never, { characters } as never) };
};

/** Déclenche la saisie à la fin de `line`, ajoutée à la scène, et renvoie ce qui est proposé. */
async function suggestAt(line: string, s = setup()) {
  // `FakeEditor.at` lirait les crochets de `[!rapport]` comme une sélection.
  const editor = new FakeEditor(`${SCENE}${line}`);
  editor.setCursor(editor.offsetToPos(SCENE.length + line.length));
  const file = s.app.file('P/Scène 1.md');
  const info = s.suggest.onTrigger(editor.getCursor(), editor as never, file as never);
  if (!info) return { editor, info, items: null, s };
  const items = await s.suggest.getSuggestions({ ...info, editor, file } as never);
  s.suggest.context = { ...info, editor, file } as never;
  return { editor, info, items, s };
}

describe('RapportSuggest', () => {
  it('ne se déclenche ni hors d’une citation, ni sans fichier', () => {
    const { suggest } = setup();
    const editor = new FakeEditor('Texte [!rel');
    editor.setCursor({ line: 0, ch: 11 });
    expect(suggest.onTrigger(editor.getCursor(), editor as never, null)).toBeNull();
    expect(suggest.onTrigger(editor.getCursor(), editor as never, setup().app.file('P/Scène 1.md') as never)).toBeNull();
  });

  it('complète l’encadré en avalant le crochet de l’appariement automatique', async () => {
    const { editor, items, s } = await suggestAt('> [!ra');
    expect(items).toEqual([{ kind: 'callout' }]);
    editor.replaceRange(']', editor.getCursor());
    s.suggest.selectSuggestion(items![0]);
    expect(editor.marked().split('\n').pop()).toBe('> [!rapport] |');
  });

  it('propose les personnages, ceux de la scène d’abord, puis ajoute une espace pour la flèche', async () => {
    const { editor, items, s } = await suggestAt('> [!rapport] ');
    expect(items).toEqual([
      { kind: 'name', name: 'MARTHE', inScene: true, then: 'arrow' },
      { kind: 'name', name: 'PAUL', inScene: true, then: 'arrow' },
      { kind: 'name', name: 'ANSELME', inScene: false, then: 'arrow' },
    ]);
    s.suggest.selectSuggestion(items![0]);
    expect(editor.marked().split('\n').pop()).toBe('> [!rapport] MARTHE |');
  });

  it('propose les flèches une fois le nom reconnu', async () => {
    const s = setup();
    await suggestAt('> [!rapport] MA', s);
    const { editor, items } = await suggestAt('> [!rapport] MARTHE ', s);
    expect(items!.map(i => (i.kind === 'arrow' ? i.arrow : null))).toEqual(['→', '↔', '←']);
    s.suggest.selectSuggestion(items![1]);
    expect(editor.marked().split('\n').pop()).toBe('> [!rapport] MARTHE ↔ |');
  });

  it('propose le second personnage sans le premier, puis les deux-points', async () => {
    const { editor, items, s } = await suggestAt('> [!rapport] MARTHE → ');
    expect(items!.map(i => (i.kind === 'name' ? i.name : null))).toEqual(['PAUL', 'ANSELME']);
    s.suggest.selectSuggestion(items![0]);
    expect(editor.marked().split('\n').pop()).toBe('> [!rapport] MARTHE → PAUL : |');
  });

  it('propose les rapports de la pièce, comptés, puis les courants', async () => {
    const { editor, items, s } = await suggestAt('> [!rapport] MARTHE → PAUL : co');
    expect(items!.map(i => (i.kind === 'nature' ? [i.nature, i.uses] : null))).toEqual([['colère', 1], ['confiance', 0]]);
    s.suggest.selectSuggestion(items![1]);
    expect(editor.marked().split('\n').pop()).toBe('> [!rapport] MARTHE → PAUL : confiance|');
  });

  it('affiche le détail de chaque suggestion', () => {
    const { suggest } = setup();
    const el = (s: Parameters<typeof suggest.renderSuggestion>[0]) => {
      const div = document.createElement('div');
      suggest.renderSuggestion(s, div);
      return [...div.children].map(c => c.textContent);
    };
    expect(el({ kind: 'callout' })).toEqual(['[!rapport]', 'rapport entre deux personnages']);
    expect(el({ kind: 'name', name: 'PAUL', inScene: true, then: 'arrow' })).toEqual(['PAUL', 'dans la scène']);
    expect(el({ kind: 'arrow', arrow: '↔', label: 'rapport mutuel' })).toEqual(['↔', 'rapport mutuel']);
    expect(el({ kind: 'nature', nature: 'colère', uses: 2 })).toEqual(['colère', '× 2']);
    expect(el({ kind: 'note-callout', callout: 'todo', label: 'à faire' })).toEqual(['[!todo]', 'à faire']);
  });

  it('propose les notes sur le même déclencheur que les rapports', async () => {
    const { items } = await suggestAt('> [');
    expect(items?.map(i => i.kind)).toEqual(['callout', 'note-callout', 'note-callout', 'note-callout', 'note-callout', 'note-callout']);

    const note = await suggestAt('> [!n');
    expect(note.items).toEqual([{ kind: 'note-callout', callout: 'note', label: 'note de l’auteur' }]);
    note.editor.replaceRange(']', note.editor.getCursor());
    note.s.suggest.selectSuggestion(note.items![0]);
    expect(note.editor.marked().split('\n').pop()).toBe('> [!note] |');
  });

  it('propose les encadrés dès > sur une ligne vide et insère le préfixe complet', async () => {
    const { editor, info, items, s } = await suggestAt('>');
    expect(info?.query).toBe('');
    expect(items?.map(i => i.kind)).toEqual(['callout', 'note-callout', 'note-callout', 'note-callout', 'note-callout', 'note-callout']);

    s.suggest.selectSuggestion(items!.find(i => i.kind === 'note-callout')!);
    expect(editor.marked().split('\n').pop()).toBe('> [!note] |');
  });

  it('normalise les espaces après > lors de l’insertion', async () => {
    const { editor, items, s } = await suggestAt('>   ');
    s.suggest.selectSuggestion(items!.find(i => i.kind === 'note-callout')!);
    expect(editor.marked().split('\n').pop()).toBe('> [!note] |');
  });

  it('reconnaît > dans une scène vide d’une pièce indexée', () => {
    const s = setup();
    const editor = new FakeEditor('>');
    editor.setCursor({ line: 0, ch: 1 });
    expect(s.suggest.onTrigger(editor.getCursor(), editor as never, s.app.file('P/Scène 1.md') as never)).not.toBeNull();
  });

  it('ne se déclenche pas sur > dans une note ordinaire', () => {
    const app = FakeApp.with({ 'Notes/note.md': '**Note :** une seule\n' });
    const suggest = new RapportSuggest(app as never, {} as never);
    const editor = new FakeEditor('**Note :** une seule\n\n>');
    editor.setCursor(editor.offsetToPos(editor.getValue().length));
    expect(suggest.onTrigger(editor.getCursor(), editor as never, app.file('Notes/note.md') as never)).toBeNull();
  });

  it('ne se déclenche pas sur > si la ligne contient déjà du texte', () => {
    const s = setup();
    const editor = new FakeEditor(`${SCENE}> citation`);
    editor.setCursor(editor.offsetToPos(SCENE.length + 1));
    expect(s.suggest.onTrigger(editor.getCursor(), editor as never, s.app.file('P/Scène 1.md') as never)).toBeNull();
  });
});
