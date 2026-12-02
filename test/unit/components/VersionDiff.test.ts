import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import VersionDiff from '../../../src/components/VersionDiff.vue';
import type { VersionDiffData } from '../../../src/version-query';

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

const DIFF: VersionDiffData = {
  label: 'Avant les coupes',
  date: '3 mars 2026',
  added: 2,
  removed: 1,
  blocks: [
    { kind: 'skip', count: 12 },
    {
      kind: 'lines',
      lines: [
        { type: 'same', text: '**HAMLET :** Être ou ne pas être.', oldNo: 13, newNo: 13 },
        { type: 'del', text: '*Il sort.*', oldNo: 14, newNo: null },
        { type: 'add', text: '*Il hésite.*', oldNo: null, newNo: 14 },
        { type: 'add', text: '*Il sort.*', oldNo: null, newNo: 15 },
      ],
    },
    { kind: 'skip', count: 1 },
  ],
};

async function mountDiff(load: () => Promise<VersionDiffData>, onOpenVersion = vi.fn()) {
  const wrapper = mount(VersionDiff, { props: { data: await load(), onOpenVersion } });
  return { wrapper, onOpenVersion };
}

const title = (w: VueWrapper) => squash(w.find('.theatre-diff .theatre-reader-title').text());
const summary = (w: VueWrapper) => squash(w.find('.theatre-diff-summary').text());

describe('VersionDiff', () => {
  it('titre la comparaison avec le nom et la date de la version', async () => {
    const { wrapper } = await mountDiff(async () => DIFF);

    expect(title(wrapper)).toBe('🕰️ « Avant les coupes » — 3 mars 2026 → maintenant');
  });

  it('omet la date quand la version n\'en a pas', async () => {
    const { wrapper } = await mountDiff(async () => ({ ...DIFF, date: '' }));

    expect(title(wrapper)).toBe('🕰️ « Avant les coupes » → maintenant');
  });

  it('ouvre la version par « Ouvrir la version »', async () => {
    const { wrapper, onOpenVersion } = await mountDiff(async () => DIFF);

    const button = wrapper.findAll('button.theatre-refresh-btn').find(b => b.text() === 'Ouvrir la version')!;
    await button.trigger('click');

    expect(onOpenVersion).toHaveBeenCalledOnce();
  });

  it('affiche le message à la place de la différence', async () => {
    const { wrapper } = await mountDiff(async () => ({
      message: 'Pièce ou version introuvable.', label: '', date: '', added: 0, removed: 0, blocks: [],
    }));

    expect(wrapper.find('.theatre-no-data').text()).toBe('Pièce ou version introuvable.');
    expect(wrapper.find('.theatre-diff-summary').exists()).toBe(false);
    expect(wrapper.find('.theatre-diff-body').exists()).toBe(false);
  });

  it('résume les lignes ajoutées et supprimées, au pluriel et au singulier', async () => {
    const { wrapper } = await mountDiff(async () => DIFF);

    expect(summary(wrapper)).toBe('+2 lignes ajoutées, −1 supprimée');
    expect(wrapper.find('.theatre-diff-added').text()).toBe('+2');
    expect(wrapper.find('.theatre-diff-removed').text()).toBe('−1');
  });

  it('accorde le résumé : « +1 ligne ajoutée, −3 supprimées »', async () => {
    const { wrapper } = await mountDiff(async () => ({ ...DIFF, added: 1, removed: 3 }));

    expect(summary(wrapper)).toBe('+1 ligne ajoutée, −3 supprimées');
  });

  it('signale l\'absence de différence', async () => {
    const { wrapper } = await mountDiff(async () => ({ ...DIFF, added: 0, removed: 0, blocks: [{ kind: 'skip', count: 40 }] }));

    expect(summary(wrapper)).toBe('+0 ligne ajoutée, −0 supprimée');
    expect(wrapper.find('.theatre-no-data').text()).toBe('Aucune différence avec cette version.');
  });

  it('ne dit pas « Aucune différence » quand il y en a', async () => {
    const { wrapper } = await mountDiff(async () => DIFF);

    expect(wrapper.find('.theatre-no-data').exists()).toBe(false);
  });

  it('résume les passages identiques sautés : « … 12 lignes identiques … », « … 1 ligne identique … »', async () => {
    const { wrapper } = await mountDiff(async () => DIFF);

    expect(wrapper.findAll('.theatre-diff-body .theatre-diff-skip').map(s => squash(s.text())))
      .toEqual(['… 12 lignes identiques …', '… 1 ligne identique …']);
  });

  it('affiche chaque ligne avec ses numéros avant et après, son signe et son texte', async () => {
    const { wrapper } = await mountDiff(async () => DIFF);

    const lines = wrapper.findAll('.theatre-diff-body .theatre-diff-line');
    expect(lines.map(l => [
      ...l.findAll('.theatre-diff-no').map(n => n.text()),
      l.find('.theatre-diff-sign').element.textContent,
      l.find('.theatre-diff-text').text(),
    ])).toEqual([
      ['13', '13', ' ', '**HAMLET :** Être ou ne pas être.'],
      ['14', '', '−', '*Il sort.*'],
      ['', '14', '+', '*Il hésite.*'],
      ['', '15', '+', '*Il sort.*'],
    ]);
  });

  it('classe chaque ligne selon sa nature : theatre-diff-same, -del, -add', async () => {
    const { wrapper } = await mountDiff(async () => DIFF);

    const kinds = wrapper.findAll('.theatre-diff-line')
      .map(l => l.classes().find(c => c !== 'theatre-diff-line'));
    expect(kinds).toEqual(['theatre-diff-same', 'theatre-diff-del', 'theatre-diff-add', 'theatre-diff-add']);
  });

  it('garde l\'ordre des blocs : passage sauté, lignes, passage sauté', async () => {
    const { wrapper } = await mountDiff(async () => DIFF);

    const order = wrapper.find('.theatre-diff-body').element.children;
    expect([...order].map(e => e.className.split(' ')[0])).toEqual([
      'theatre-diff-skip', 'theatre-diff-line', 'theatre-diff-line', 'theatre-diff-line', 'theatre-diff-line', 'theatre-diff-skip',
    ]);
  });

  it('demande un rechargement par « ↻ Actualiser » et affiche la comparaison reçue ensuite', async () => {
    const onRefresh = vi.fn();
    const wrapper = mount(VersionDiff, { props: { data: DIFF, onRefresh } });

    const button = wrapper.findAll('button.theatre-refresh-btn').find(b => b.text() === '↻ Actualiser')!;
    await button.trigger('click');
    await wrapper.setProps({ data: { ...DIFF, added: 5, label: 'v2' } });

    expect(onRefresh).toHaveBeenCalledOnce();
    expect(summary(wrapper)).toBe('+5 lignes ajoutées, −1 supprimée');
    expect(title(wrapper)).toBe('🕰️ « v2 » — 3 mars 2026 → maintenant');
  });

});
