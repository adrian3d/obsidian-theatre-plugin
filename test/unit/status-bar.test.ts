import { describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { openMarkdownView } from '../obsidian/fake-editor';
import { TheatreStatusBar } from '../../src/status-bar';
import { CharacterIndex } from '../../src/characters';
import { WritingTracker, dayKey } from '../../src/writing-log';
import { DEFAULT_SETTINGS, type TheatreSettings } from '../../src/types';

const SCENES = '# Hamlet\n\n### Scène 1\n\n**A :** un deux trois\n**B :** quatre\n\n### Scène 2\n\n**A :** cinq';

/** Obsidian ajoute `toggle()` aux éléments ; le double du DOM ne l’a pas. */
const statusEl = () => {
  const el = document.createElement('div') as unknown as HTMLElement & { toggle(show: boolean): void; shown: boolean };
  el.shown = true;
  el.toggle = show => { el.shown = show; };
  return el;
};

const mount = (files: Record<string, string>, settings: Partial<TheatreSettings> = {}) => {
  const app = FakeApp.with(files);
  const s = { ...DEFAULT_SETTINGS, writingLog: {}, ...settings };
  const writing = new WritingTracker(() => s.writingLog, () => undefined);
  const plugin = { app, settings: s, writing, characters: new CharacterIndex(app as never, () => s) };
  const el = statusEl();
  const bar = new TheatreStatusBar(plugin as never, el);
  return { app, el, bar, writing };
};

const refresh = async (bar: TheatreStatusBar, el: { textContent: string | null }, until: (el: never) => boolean) => {
  bar.request();
  await vi.waitFor(() => expect(until(el as never)).toBe(true), { timeout: 2000 });
};

describe('TheatreStatusBar', () => {
  it('se cache à la création', () => {
    const { el } = mount({});

    expect(el.shown).toBe(false);
    expect(el.className).toBe('theatre-status');
    expect(el.getAttribute('data-tooltip-position')).toBe('top');
  });

  it('montre la scène sous le curseur, ses répliques et sa durée, et la pièce entière en infobulle', async () => {
    const { app, el, bar } = mount({ 'Hamlet.md': SCENES });
    const view = openMarkdownView(app, app.file('Hamlet.md'), SCENES, { active: true });
    view.editor.setCursor({ line: 4, ch: 0 });

    await refresh(bar, el, (e: typeof el) => e.shown);

    expect(el.textContent).toBe('🎭 Scène 1 · 2 répl. · ≈ < 1 min');
    expect(el.getAttribute('aria-label')).toBe('Pièce : 3 répliques · 5 mots · ≈ < 1 min (à 130 mots/min)\nAujourd’hui : 0 mot écrit');
  });

  it('utilise le nom du fichier pour une scène découpée sans titre ###', async () => {
    const content = '**A :** un deux';
    const { app, el, bar } = mount({
      'P/index.md': '# P\n',
      'P/Acte I/Scène 1 - Le quai.md': content,
    });
    const view = openMarkdownView(app, app.file('P/Acte I/Scène 1 - Le quai.md'), content, { active: true });
    view.editor.setCursor({ line: 0, ch: 0 });

    await refresh(bar, el, (e: typeof el) => e.shown);

    expect(el.textContent).toBe('🎭 Scène 1 - Le quai · 1 répl. · ≈ < 1 min');
  });

  it('compte la pièce entière hors de toute scène, sous son nom, et affiche l’objectif d’écriture du jour', async () => {
    const { app, el, bar } = mount({ 'Hamlet.md': SCENES }, { dailyWordGoal: 100, writingLog: { [dayKey()]: 120 } });
    openMarkdownView(app, app.file('Hamlet.md'), SCENES, { active: true });

    await refresh(bar, el, (e: typeof el) => e.shown);

    expect(el.textContent).toBe('🎭 Hamlet · 3 répl. · ≈ < 1 min · 120/100 mots ✓');
  });

  it('se cache sans éditeur actif, hors d’une pièce, ou si le réglage est désactivé tout en comptant les mots écrits', async () => {
    const none = mount({});
    none.el.shown = true;
    await refresh(none.bar, none.el, (e: typeof none.el) => !e.shown);

    const note = mount({ 'Note.md': 'texte' });
    openMarkdownView(note.app, note.app.file('Note.md'), 'texte', { active: true });
    note.el.shown = true;
    const observeNote = vi.spyOn(note.writing, 'observe');
    await refresh(note.bar, note.el, (e: typeof note.el) => !e.shown);
    expect(observeNote).not.toHaveBeenCalled();

    const off = mount({ 'Hamlet.md': SCENES }, { statusBar: false });
    openMarkdownView(off.app, off.app.file('Hamlet.md'), SCENES, { active: true });
    off.el.shown = true;
    const observe = vi.spyOn(off.writing, 'observe');
    await refresh(off.bar, off.el, (e: typeof off.el) => !e.shown);
    expect(observe).toHaveBeenCalledWith('Hamlet.md', SCENES);
  });
});
