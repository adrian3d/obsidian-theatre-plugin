import { describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { CharacterHues } from '../../src/character-hues';
import { hueFor } from '../../src/cast';

const distance = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

const PLAY = {
  'H/index.md': '---\npersonnages:\n  - HAMLET\n  - OPHÉLIE\n  - LAERTE\n  - YORICK\n---\n# Hamlet\n',
  'H/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.',
  'H/Scène 2.md': '### Scène 2\n\n**OPHÉLIE :** Seigneur.',
  'H/Personnages/HAMLET.md': '---\npersonnage: HAMLET\ngroupe: La cour\n---\n# HAMLET\n',
  'H/Personnages/OPHÉLIE.md': '---\ngroupe: Les Polonius\n---\n# OPHÉLIE\n',
  'H/Personnages/LAERTE.md': '---\ngroupe: les polonius\n---\n# LAERTE\n',
};

describe('CharacterHues', () => {
  it('donne aux membres d’un groupe des teintes voisines, la teinte du nom aux autres, depuis une scène comme depuis une fiche', () => {
    const app   = FakeApp.with(PLAY);
    const hues  = new CharacterHues(app as never);
    const scene = app.file('H/Scène 1.md') as never;

    expect(hues.hueOf(scene, 'HAMLET')).toBe(hueFor('La cour'));
    const [ophelie, laerte] = [hues.hueOf(scene, 'OPHÉLIE'), hues.hueOf(scene, 'Laerte')];
    expect(distance(ophelie, laerte)).toBe(14);
    expect(hues.hueOf(scene, 'YORICK')).toBe(hueFor('YORICK'));
    expect(hues.hueOf(app.file('H/Personnages/LAERTE.md') as never, 'LAERTE')).toBe(laerte);
    expect(hues.hueOf(null, 'HAMLET')).toBe(hueFor('HAMLET'));
  });

  it('prévient quand une fiche change les couleurs d’une pièce déjà vue, pas quand elle les laisse telles quelles', async () => {
    const app    = FakeApp.with(PLAY);
    const hues   = new CharacterHues(app as never);
    const scene  = app.file('H/Scène 1.md') as never;
    const listen = vi.fn();
    hues.changed.on(listen);
    hues.hueOf(scene, 'HAMLET');

    const sheet = app.file('H/Personnages/HAMLET.md');
    await app.vault.modify(sheet as never, '---\npersonnage: HAMLET\ngroupe: La cour\n---\n# HAMLET\n\nNotes.\n');
    hues.fileChanged(sheet as never);
    expect(listen).not.toHaveBeenCalled();

    await app.vault.modify(sheet as never, '---\npersonnage: HAMLET\ngroupe: Les Polonius\n---\n# HAMLET\n');
    hues.fileChanged(sheet as never);
    expect(listen).toHaveBeenCalledOnce();
    expect(distance(hues.hueOf(scene, 'HAMLET'), hues.hueOf(scene, 'OPHÉLIE'))).toBe(14);
  });
});
