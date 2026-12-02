import { describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { FakeEditor } from '../obsidian/fake-editor';
import { CharacterSuggest } from '../../src/character-suggest';
import { CharacterIndex, type CharacterChoice } from '../../src/characters';
import { hueFor } from '../../src/cast';
import { DEFAULT_SETTINGS } from '../../src/types';

const CHOICES: CharacterChoice[] = [
  { name: 'HAMLET', description: 'prince', predicted: true },
  { name: 'HORATIO', predicted: false },
  { name: 'OPHÉLIE', predicted: false },
];

const suggest = (choices = CHOICES, characterColors = true) => {
  const app = FakeApp.with({ 'Hamlet.md': '' });
  const characters = { choices: vi.fn(async () => choices) };
  const plugin = { app, characters, settings: { ...DEFAULT_SETTINGS, characterColors } };
  return { app, characters, suggest: new CharacterSuggest(app as never, plugin as never) };
};

const trigger = (marked: string) => {
  const editor = FakeEditor.at(marked);
  return { editor, info: suggest().suggest.onTrigger(editor.getCursor(), editor as never, null) };
};

describe('CharacterSuggest.onTrigger', () => {
  it('se déclenche sur ** en début de ligne, éventuellement indenté, avec le début du nom', () => {
    expect(trigger('**HAM|').info).toEqual({ start: { line: 0, ch: 2 }, end: { line: 0, ch: 5 }, query: 'HAM' });
    expect(trigger('x\n  **|').info).toEqual({ start: { line: 1, ch: 4 }, end: { line: 1, ch: 4 }, query: '' });
    expect(trigger('**Jean-Pierre l’Ainé|').info?.query).toBe('Jean-Pierre l’Ainé');
  });

  it('ne se déclenche pas au milieu d’une ligne, après les deux-points, ni sur un nom qui commence par une espace', () => {
    expect(trigger('texte **HAM|').info).toBeNull();
    expect(trigger('**HAMLET :** |').info).toBeNull();
    expect(trigger('** HAM|').info).toBeNull();
    expect(trigger('*HAM|').info).toBeNull();
  });
});

describe('CharacterSuggest.getSuggestions', () => {
  it('sans saisie, propose tous les personnages dans l’ordre prédit, avec le suivant probable', async () => {
    const { app, characters, suggest: s } = suggest();
    const editor = new FakeEditor('**A :** a\n**');

    const items = await s.getSuggestions({ file: app.file('Hamlet.md'), editor, start: { line: 1, ch: 2 }, end: { line: 1, ch: 2 }, query: '' } as never);

    expect(characters.choices).toHaveBeenCalledWith(app.file('Hamlet.md'), '**A :** a\n**', 1);
    expect(items).toEqual([
      { name: 'HAMLET', description: 'prince', predicted: true },
      { name: 'HORATIO', description: undefined, predicted: false },
      { name: 'OPHÉLIE', description: undefined, predicted: false },
    ]);
  });

  it('filtre sans accents ni casse, perd la prédiction et propose un nouveau personnage en majuscules', async () => {
    const { app, suggest: s } = suggest();

    const items = await s.getSuggestions({ file: app.file('Hamlet.md'), editor: new FakeEditor(''), start: { line: 0, ch: 2 }, query: ' h ' } as never);
    const exact = await s.getSuggestions({ file: app.file('Hamlet.md'), editor: new FakeEditor(''), start: { line: 0, ch: 2 }, query: 'ophelie' } as never);

    expect(items).toEqual([
      { name: 'HAMLET', description: 'prince', predicted: false },
      { name: 'HORATIO', description: undefined, predicted: false },
      { name: 'OPHÉLIE', description: undefined, predicted: false },
      { name: 'H', isNew: true },
    ]);
    // NOTE: comportement actuel discutable : « ophelie » trouve OPHÉLIE mais propose aussi un nouveau personnage OPHELIE.
    expect(exact.map(i => [i.name, i.isNew])).toEqual([['OPHÉLIE', undefined], ['OPHELIE', true]]);
  });

  it('ne propose rien sans fichier', async () => {
    const { suggest: s } = suggest();

    expect(await s.getSuggestions({ file: null, editor: new FakeEditor(''), start: { line: 0, ch: 2 }, query: '' } as never)).toEqual([]);
  });

  it('s’appuie sur les personnages de toute la pièce avec le vrai index', async () => {
    const app = FakeApp.with({
      'P/index.md': '---\npersonnages:\n  - HAMLET, prince\n---\n# P',
      'P/Scène 1.md': '**OPHÉLIE :** Oui.',
      'P/Scène 2.md': '',
    });
    const settings = { ...DEFAULT_SETTINGS };
    const plugin = { app, settings, characters: new CharacterIndex(app as never, () => settings) };
    const s = new CharacterSuggest(app as never, plugin as never);

    const items = await s.getSuggestions({ file: app.file('P/Scène 2.md'), editor: new FakeEditor('**HAMLET :** Non.\n**'), start: { line: 1, ch: 2 }, query: '' } as never);

    expect(items).toEqual([
      { name: 'OPHÉLIE', description: undefined, predicted: false },
      { name: 'HAMLET', description: 'prince', predicted: false },
    ]);
  });
});

describe('CharacterSuggest : affichage et choix', () => {
  it('affiche le nom coloré, la description et l’indice « suivant probable »', () => {
    const el = document.createElement('div');

    suggest().suggest.renderSuggestion({ name: 'HAMLET', description: 'prince', predicted: true }, el);

    expect(el.className).toBe('theatre-suggest-item');
    expect([...el.children].map(c => [c.className, c.textContent])).toEqual([
      ['theatre-suggest-name theatre-colored', 'HAMLET'],
      ['theatre-suggest-desc', 'prince'],
      ['theatre-suggest-hint', 'suivant probable'],
    ]);
    expect((el.children[0] as HTMLElement).style.getPropertyValue('--theatre-hue')).toBe(String(hueFor('HAMLET')));
  });

  it('annonce un nouveau personnage sans couleur', () => {
    const el = document.createElement('div');

    suggest().suggest.renderSuggestion({ name: 'LAERTE', isNew: true }, el);

    expect([...el.children].map(c => [c.className, c.textContent])).toEqual([
      ['theatre-suggest-new', 'Nouveau personnage : '],
      ['theatre-suggest-name', 'LAERTE'],
    ]);
  });

  const choose = (marked: string, name: string) => {
    const { suggest: s } = suggest();
    const editor = FakeEditor.at(marked);
    const info = s.onTrigger(editor.getCursor(), editor as never, null) as { start: unknown; end: unknown };
    s.context = { editor, start: info.start, end: info.end } as never;
    s.selectSuggestion({ name });
    return editor.marked();
  };

  it('écrit l’étiquette complète et place le curseur après', () => {
    expect(choose('**HA|', 'HAMLET')).toBe('**HAMLET :** |');
  });

  it('remplace la fin d’une étiquette existante ou les ** ajoutés par l’appariement automatique', () => {
    expect(choose('**HAM|LET :** Être.', 'HORATIO')).toBe('**HORATIO :** |Être.');
    expect(choose('**|**', 'HAMLET')).toBe('**HAMLET :** |');
  });

  it('ne fait rien sans contexte', () => {
    const { suggest: s } = suggest();

    expect(() => s.selectSuggestion({ name: 'HAMLET' })).not.toThrow();
  });
});
