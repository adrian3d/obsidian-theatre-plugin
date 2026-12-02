import { describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { FakeApp } from '../obsidian/fake-app';
import { CharacterBlock } from '../../src/character-block';
import { DEFAULT_SETTINGS } from '../../src/types';

const play = () => FakeApp.with({
  'H/index.md': '# H\n',
  'H/Acte I/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.\n\n**OPHÉLIE :** Non.',
  'H/Acte I/Scène 2.md': '### Scène 2\n\n**OPHÉLIE :** Seule.',
  'H/Personnages/HAMLET.md': '---\npersonnage: HAMLET\n---\n# HAMLET\n',
});

describe('CharacterBlock', () => {
  it('affiche ce que dit le personnage dans la pièce, sans modifier la fiche', async () => {
    const app = play();
    const el = document.createElement('div');
    const block = new CharacterBlock(el, app as never, { settings: DEFAULT_SETTINGS }, app.file('H/Personnages/HAMLET.md') as never, '');

    block.load();
    await flushPromises();

    expect(el.querySelector('.theatre-sheet-summary')?.textContent).toBe('1 réplique · 1 mot · ≈ < 1 min · 1 scène sur 2');
    expect(app.vault.text('H/Personnages/HAMLET.md')).toBe('---\npersonnage: HAMLET\n---\n# HAMLET\n');
    block.unload();
    expect(el.childNodes).toHaveLength(0);
  });

  it('se met à jour quand une scène change', async () => {
    vi.useFakeTimers();
    const app = play();
    const el = document.createElement('div');
    const block = new CharacterBlock(el, app as never, { settings: DEFAULT_SETTINGS }, app.file('H/Personnages/HAMLET.md') as never, '');
    block.load();
    await vi.runAllTimersAsync();

    await app.vault.modify(app.file('H/Acte I/Scène 2.md') as never, '### Scène 2\n\n**OPHÉLIE :** Seule.\n\n**HAMLET :** Moi aussi.');
    await vi.advanceTimersByTimeAsync(1100);
    await flushPromises();

    expect(el.querySelector('.theatre-sheet-summary')?.textContent).toBe('2 répliques · 3 mots · ≈ < 1 min · 2 scènes sur 2');
    vi.useRealTimers();
  });
});
