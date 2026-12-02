import { describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { CharacterIndex } from '../../src/characters';
import { DEFAULT_SETTINGS, type TheatreSettings } from '../../src/types';

const play = () => FakeApp.with({
  'Hamlet/index.md': '---\npersonnages:\n  - Hamlet, prince de Danemark\n  - HORATIO: ami\n---\n# Hamlet\n',
  'Hamlet/Acte I/Scène 1.md': '**HAMLET :** Être ou ne pas.\n*Un temps.*\n**OPHÉLIE :** Seigneur *(bas)* oui.\n',
  'Hamlet/Acte I/Scène 2.md': '**HAMLET :** Encore.\n**Hamlet :** Bis.\n\n*Un temps.*\n',
});

const index = (app: FakeApp, settings: Partial<TheatreSettings> = {}) =>
  new CharacterIndex(app as never, () => ({ ...DEFAULT_SETTINGS, ...settings }));

describe('CharacterIndex.playCast', () => {
  it('additionne répliques, mots et didascalies de toutes les scènes et retient la forme la plus fréquente d’un nom', async () => {
    const app = play();

    const cast = await index(app, { characters: ['POLONIUS', 'ophélie'] }).playCast(app.file('Hamlet/Acte I/Scène 1.md') as never);

    expect(cast.play.root).toBe(app.folder('Hamlet'));
    expect(cast.names).toEqual(['HAMLET', 'HORATIO', 'OPHÉLIE', 'POLONIUS']);
    expect([...cast.counts]).toEqual([['HAMLET', 2], ['OPHÉLIE', 1], ['Hamlet', 1]]);
    expect(cast.cast).toEqual([{ name: 'Hamlet', description: 'prince de Danemark' }, { name: 'HORATIO', description: 'ami' }]);
    expect([...cast.descriptions]).toEqual([['HAMLET', 'prince de Danemark'], ['HORATIO', 'ami']]);
    expect(cast.replies).toBe(4);
    expect(cast.words).toBe(8);
    expect([...cast.stages.lines]).toEqual([['Un temps.', 2]]);
    expect([...cast.stages.asides]).toEqual([['(bas)', 1]]);
  });

  it('sans détection automatique, ne propose que la distribution et les personnages des réglages', async () => {
    const app = play();

    const cast = await index(app, { autoDetectCharacters: false, characters: ['POLONIUS'] }).playCast(app.file('Hamlet/index.md') as never);

    expect(cast.names).toEqual(['Hamlet', 'HORATIO', 'POLONIUS']);
    expect(cast.counts.get('HAMLET')).toBe(2);
  });

  it('lit le fichier en cours d’édition depuis le texte fourni, sans le mettre en cache', async () => {
    const app = play();
    const characters = index(app);
    const file = app.file('Hamlet/Acte I/Scène 2.md');

    const live = await characters.playCast(file as never, '**LAERTE :** Vite.');
    const disk = await characters.playCast(file as never);

    expect([...live.counts]).toEqual([['HAMLET', 1], ['OPHÉLIE', 1], ['LAERTE', 1]]);
    expect(disk.counts.get('LAERTE')).toBeUndefined();
  });

  it('ne relit un fichier que si sa date de modification a changé ou qu’il a été oublié', async () => {
    const app = play();
    const characters = index(app);
    const read = vi.spyOn(app.vault, 'cachedRead');
    const scene1 = app.file('Hamlet/Acte I/Scène 1.md');
    const scene2 = app.file('Hamlet/Acte I/Scène 2.md');

    await characters.playCast(scene1 as never);
    await characters.playCast(scene1 as never);
    expect(read).toHaveBeenCalledTimes(2);

    await app.vault.modify(scene2, '**LAERTE :** Vite.');
    const cast = await characters.playCast(scene1 as never);
    expect(read).toHaveBeenCalledTimes(3);
    expect(read.mock.calls[2][0]).toBe(scene2);
    expect(cast.counts.get('LAERTE')).toBe(1);

    characters.forget(scene1.path);
    await characters.playCast(scene1 as never);
    expect(read).toHaveBeenCalledTimes(4);
    expect(read.mock.calls[3][0]).toBe(scene1);
  });

  it('sans distribution, ne décrit personne', async () => {
    const app = FakeApp.with({ 'Note.md': '# Note\n\n**A :** a\n**B :** b' });

    const cast = await index(app).playCast(app.file('Note.md') as never);

    expect(cast.cast).toEqual([]);
    expect(cast.names).toEqual(['A', 'B']);
  });
});

describe('CharacterIndex.choices', () => {
  it('propose d’abord l’interlocuteur d’avant le dernier, marqué comme suivant probable, puis le dernier à la fin', async () => {
    const app = play();
    const content = '**HAMLET :** Être.\n**OPHÉLIE :** Seigneur.\n\n**';

    const choices = await index(app).choices(app.file('Hamlet/Acte I/Scène 1.md') as never, content, 3);

    expect(choices).toEqual([
      { name: 'HAMLET', description: 'prince de Danemark', predicted: true },
      { name: 'HORATIO', description: 'ami', predicted: false },
      { name: 'OPHÉLIE', description: undefined, predicted: false },
    ]);
  });
});
