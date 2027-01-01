import { describe, expect, it } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { openMarkdownView } from '../obsidian/fake-editor';
import { loadPanelContext } from '../../src/character-panel-query';
import { CharacterPanelView } from '../../src/character-panel-view';
import { Signal } from '../../src/signal';
import { DEFAULT_SETTINGS } from '../../src/types';

const S1 = '### Scène 1\n\n**HAMLET :** Être.\n\n**OPHÉLIE :** Non.\n\n> [!rapport] HAMLET → OPHÉLIE : rejet';
const S2 = '---\nstatut: brouillon\n---\n### Scène 2\n\n**HAMLET :** Encore.\n\n*Il sort.*';

const play = () => FakeApp.with({
  'H/index.md': '---\npersonnages:\n  - HAMLET, prince de Danemark\n  - OPHÉLIE\n---\n# Hamlet\n',
  'H/Acte I/Scène 1.md': S1,
  'H/Acte I/Scène 2.md': S2,
  'H/Personnages/HAMLET.md': '---\npersonnage: HAMLET\nâge: 30\nemploi: jeune premier\ngroupe: \n---\n# HAMLET\n\n## Rapports\n\n- [[OPHÉLIE]] (amour)\n',
});

describe('loadPanelContext', () => {
  it('lit la pièce : présence, distribution, fiches, rapports et répliques de chaque fichier', async () => {
    const app = play();
    const context = await loadPanelContext(app as never, app.file('H/Acte I/Scène 2.md') as never, false);

    expect(context.files).toEqual(['H/Acte I/Scène 1.md', 'H/Acte I/Scène 2.md']);
    expect(context.scenes).toEqual([
      { title: 'Acte I › Scène 1', order: 0, line: null },
      { title: 'Acte I › Scène 2', order: 1, line: null },
    ]);
    expect(context.cast).toEqual([{ name: 'HAMLET', description: 'prince de Danemark' }, { name: 'OPHÉLIE', description: '' }]);
    expect(context.sheets).toEqual({
      HAMLET: { path: 'H/Personnages/HAMLET.md', properties: [{ label: 'Âge', value: '30' }, { label: 'Emploi', value: 'jeune premier' }] },
    });
    expect(context.steps.map(s => [s.scene, s.nature])).toEqual([[-1, 'amour'], [0, 'rejet']]);
    expect(context.replies.map(r => [r.order, r.line, r.name])).toEqual([[0, 2, 'HAMLET'], [0, 4, 'OPHÉLIE'], [1, 5, 'HAMLET']]);
    expect(context.sheetFolder).toBe('H/Personnages/');
  });

  it('lit chaque scène une seule fois pendant la construction du contexte', async () => {
    const app = play();
    const read = vi.spyOn(app.vault, 'cachedRead');

    await loadPanelContext(app as never, app.file('H/Acte I/Scène 2.md') as never, false);

    for (const path of ['H/Acte I/Scène 1.md', 'H/Acte I/Scène 2.md']) {
      expect(read.mock.calls.filter(([file]) => file.path === path)).toHaveLength(1);
    }
  });
});

describe('CharacterPanelView', () => {
  const open = async (text: string, path = 'H/Acte I/Scène 2.md') => {
    const app = play();
    app.vault.put('Courses.md', 'Du pain.');
    const view = openMarkdownView(app, app.file(path), text, { active: true });
    const host = { settings: DEFAULT_SETTINGS, editorActivity: new Signal() };
    const panel = new CharacterPanelView({ app } as never, host);
    await panel.onOpen();
    await flushPromises();
    return { app, view, host, panel, el: panel.contentEl };
  };

  it('hors d’une réplique, invite à y placer le curseur', async () => {
    const { el } = await open(S2);
    expect(el.querySelector('.theatre-no-data')?.textContent).toBe('Placez le curseur dans une réplique.');
  });

  it('dans une note hors de la pièce, invite à ouvrir une scène', async () => {
    const { el } = await open('Du pain.', 'Courses.md');
    expect(el.querySelector('.theatre-no-data')?.textContent).toBe('Ouvrez une scène de la pièce.');
  });

  it('ne copie pas le document à chaque activité de l’éditeur', async () => {
    const { view, host } = await open(S2);
    const getValue = vi.spyOn(view.editor, 'getValue');

    view.editor.setCursor({ line: 5, ch: 3 });
    host.editorActivity.emit();
    await flushPromises();

    expect(getValue).not.toHaveBeenCalled();
  });

  it('suit le curseur : le personnage, ses rapports à ce moment, ses répliques précédentes ; il reste affiché hors des répliques', async () => {
    const { el, view, host } = await open(S2);

    view.editor.setCursor({ line: 5, ch: 3 });
    host.editorActivity.emit();
    await flushPromises();

    expect(el.querySelector('.theatre-panel-name')?.textContent).toBe('HAMLET');
    expect(el.querySelector('.theatre-panel-description')?.textContent).toBe('prince de Danemark');
    expect(el.querySelector('.theatre-panel-stats')?.textContent).toBe('2 répliques · 2 scènes sur 2');
    expect(el.querySelector('.theatre-panel-sheet')?.textContent?.trim()).toBe('Ouvrir la fiche');
    expect([...el.querySelectorAll('.theatre-sheet-step')].map(b => b.textContent)).toEqual(['→ rejet']);
    expect([...el.querySelectorAll('.theatre-panel-reply')].map(r => r.textContent)).toEqual(['Acte I › Scène 1Être.']);

    view.editor.setCursor({ line: 3, ch: 0 });
    host.editorActivity.emit();
    await flushPromises();
    expect(el.querySelector('.theatre-panel-name')?.textContent).toBe('HAMLET');
  });
});
