import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { parseDocument } from '../../src/parser';

describe('infrastructure de test', () => {
  it('lit une réplique avec le vrai parseur', () => {
    const blocks = parseDocument('**HAMLET :** Être ou ne pas être.');
    expect(blocks.map(b => b.type)).toContain('character');
  });

  it('expose le frontmatter du coffre en mémoire', () => {
    const app = FakeApp.with({ 'Pièce/index.md': '---\npersonnages:\n  - HAMLET, prince\n---\n# Hamlet\n' });
    const file = app.vault.getAbstractFileByPath('Pièce/index.md');
    expect(app.metadataCache.getFileCache(file as never)?.frontmatter).toEqual({ personnages: ['HAMLET, prince'] });
    expect(app.vault.getAbstractFileByPath('Pièce')).not.toBeNull();
  });
});

import { mount } from '@vue/test-utils';
import LayoutPreview from '../../src/components/LayoutPreview.vue';
import { DEFAULT_LAYOUT } from '../../src/layout';

describe('composants Vue', () => {
  it('monte un composant SFC', () => {
    const w = mount(LayoutPreview, { props: { options: DEFAULT_LAYOUT, sceneCast: false, width: 100 } });
    expect(w.html()).toContain('theatre-layout-preview');
  });
});
