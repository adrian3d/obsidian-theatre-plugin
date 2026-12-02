import { describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { FakeEditor } from '../obsidian/fake-editor';
import { StageSuggest } from '../../src/stage-suggest';
import { CharacterIndex } from '../../src/characters';
import { DEFAULT_SETTINGS } from '../../src/types';

interface CastStub {
  replies: number;
  cast: unknown[];
  play: { indexed: boolean };
  stages: { lines: Map<string, number>; asides: Map<string, number> };
}

const cast = (over: Partial<CastStub> = {}): CastStub => ({
  replies: 3,
  cast: [],
  play: { indexed: false },
  stages: { lines: new Map([['Il hésite.', 2]]), asides: new Map([['(bas)', 1]]) },
  ...over,
});

const suggest = (stub = cast()) => {
  const app = FakeApp.with({ 'Hamlet.md': '' });
  const characters = { playCast: vi.fn(async () => stub) };
  return { app, characters, suggest: new StageSuggest(app as never, { app, characters } as never) };
};

const trigger = (s: StageSuggest, marked: string) => {
  const editor = FakeEditor.at(marked);
  return { editor, info: s.onTrigger(editor.getCursor(), editor as never, null) as { start: unknown; end: unknown; query: string } | null };
};

describe('StageSuggest.onTrigger', () => {
  it('se déclenche sur * en début de ligne suivi d’un caractère autre qu’une espace', () => {
    const { suggest: s } = suggest();

    expect(trigger(s, '  *Un t|').info).toEqual({ start: { line: 0, ch: 2 }, end: { line: 0, ch: 7 }, query: 'Un t' });
    expect(trigger(s, '*|').info).toBeNull();
    expect(trigger(s, '* liste|').info).toBeNull();
    expect(trigger(s, '**HAM|').info).toBeNull();
  });

  it('se déclenche sur *( après l’étiquette d’une réplique, et seulement là', () => {
    const { suggest: s } = suggest();

    expect(trigger(s, '**A :** Oui *(à p|').info).toEqual({ start: { line: 0, ch: 12 }, end: { line: 0, ch: 17 }, query: '(à p' });
    expect(trigger(s, '**A :** *(|').info?.query).toBe('(');
    expect(trigger(s, 'Texte *(à p|').info).toBeNull();
    expect(trigger(s, '**A :** *(bas)* et|').info).toBeNull();
  });
});

describe('StageSuggest.getSuggestions', () => {
  it('propose les didascalies déjà employées puis les courantes qui correspondent, sans la saisie exacte', async () => {
    const { app, suggest: s } = suggest();
    trigger(s, '*il|');

    const items = await s.getSuggestions({ file: app.file('Hamlet.md'), editor: new FakeEditor(''), query: 'il ' } as never);
    const exact = await s.getSuggestions({ file: app.file('Hamlet.md'), editor: new FakeEditor(''), query: 'Silence.' } as never);

    expect(items).toEqual([
      { text: 'Il hésite.', uses: 2 },
      { text: 'Il entre.', uses: 0 },
      { text: 'Ils entrent.', uses: 0 },
      { text: 'Il sort.', uses: 0 },
      { text: 'Ils sortent.', uses: 0 },
      { text: 'Silence.', uses: 0 },
      { text: 'Un long silence.', uses: 0 },
    ]);
    expect(exact.map(i => i.text)).toEqual(['Un long silence.']);
  });

  it('en ligne, propose les apartés entre parenthèses', async () => {
    const { app, suggest: s } = suggest();
    trigger(s, '**A :** *(|');

    const items = await s.getSuggestions({ file: app.file('Hamlet.md'), editor: new FakeEditor(''), query: '(b' } as never);

    expect(items).toEqual([{ text: '(bas)', uses: 1 }]);
  });

  it('ne propose rien sans fichier, ni dans une note sans réplique, distribution ni index de pièce', async () => {
    const { app, suggest: s } = suggest(cast({ replies: 0 }));

    expect(await s.getSuggestions({ file: null, editor: new FakeEditor(''), query: '' } as never)).toEqual([]);
    expect(await s.getSuggestions({ file: app.file('Hamlet.md'), editor: new FakeEditor(''), query: '' } as never)).toEqual([]);
    expect(await suggest(cast({ replies: 0, play: { indexed: true } })).suggest
      .getSuggestions({ file: app.file('Hamlet.md'), editor: new FakeEditor(''), query: 'rid' } as never)).toEqual([{ text: 'Rideau.', uses: 0 }]);
  });

  it('compte les didascalies de toute la pièce avec le vrai index', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P',
      'P/Scène 1.md': '**A :** a\n\n*Noir.*\n\n*Noir.*',
      'P/Scène 2.md': '',
    });
    const settings = { ...DEFAULT_SETTINGS };
    const s = new StageSuggest(app as never, { app, characters: new CharacterIndex(app as never, () => settings) } as never);
    trigger(s, '*n|');

    const items = await s.getSuggestions({ file: app.file('P/Scène 2.md'), editor: new FakeEditor('*n'), query: 'n' } as never);

    expect(items[0]).toEqual({ text: 'Noir.', uses: 2 });
  });
});

describe('StageSuggest : affichage et choix', () => {
  it('affiche la didascalie et son nombre d’emplois', () => {
    const el = document.createElement('div');

    suggest().suggest.renderSuggestion({ text: 'Un temps.', uses: 3 }, el);
    const unused = document.createElement('div');
    suggest().suggest.renderSuggestion({ text: 'Noir.', uses: 0 }, unused);

    expect([...el.children].map(c => [c.className, c.textContent])).toEqual([
      ['theatre-suggest-stage', 'Un temps.'], ['theatre-suggest-hint', '× 3'],
    ]);
    expect(unused.children).toHaveLength(1);
  });

  const choose = (marked: string, text: string) => {
    const { suggest: s } = suggest();
    const { editor, info } = trigger(s, marked);
    s.context = { editor, start: info!.start, end: info!.end } as never;
    s.selectSuggestion({ text, uses: 0 });
    return editor.marked();
  };

  it('écrit la didascalie entre astérisques en avalant celui de l’appariement automatique', () => {
    expect(choose('*Un t|', 'Un temps.')).toBe('*Un temps.*|');
    expect(choose('*Un t|*', 'Un temps.')).toBe('*Un temps.*|');
  });

  it('en ligne, ajoute une espace après et avale la fermeture )*', () => {
    // NOTE: comportement actuel discutable : l’espace ajoutée double celle qui suivait déjà la fermeture.
    expect(choose('**A :** Oui *(à p|)* non', '(à part)')).toBe('**A :** Oui *(à part)* | non');
    expect(choose('**A :** Oui *(à p|', '(à part)')).toBe('**A :** Oui *(à part)* |');
  });
});
