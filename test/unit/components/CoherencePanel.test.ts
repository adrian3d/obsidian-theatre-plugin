import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import CoherencePanel from '../../../src/components/CoherencePanel.vue';
import type { Issue } from '../../../src/coherence';

const ISSUES: Issue[] = [
  { domain: 'presence', code: 'vanishes', severity: 'warning', message: 'PAUL ne parle plus après Acte I : un fil abandonné ?', characters: ['PAUL'] },
  { domain: 'kinship', code: 'kin-sibling-ancestor', severity: 'error', message: 'PAUL est à la fois enfant et frère ou sœur de MARTHE.', characters: ['PAUL', 'MARTHE'], at: { file: 'P.md', line: null } },
  { domain: 'relations', code: 'absent', severity: 'warning', message: 'S2 : …', characters: ['PAUL'], at: { file: 'S2.md', line: 7 } },
  { domain: 'relations', code: 'one-way', severity: 'warning', message: 'La fiche de MARTHE le dit…', characters: ['PAUL', 'MARTHE'], fix: { from: 'PAUL', kind: 'parents', to: 'MARTHE' } },
];

describe('CoherencePanel', () => {
  it('range les signalements par domaine, incohérences en rouge, et les compte', () => {
    const wrapper = mount(CoherencePanel, { props: { data: { title: 'La danse', issues: ISSUES } } });

    expect(wrapper.find('.theatre-coherence-count').text()).toBe('1 incohérence · 3 points à vérifier');
    expect(wrapper.findAll('.theatre-coherence-section h4').map(h => h.text())).toEqual(['Parenté', 'Liens et rapports', 'Présence en scène']);
    const first = wrapper.find('.theatre-issue');
    expect(first.classes()).toContain('theatre-issue-error');
    expect(first.find('.theatre-issue-severity').text()).toBe('Incohérent');
  });

  it('sans signalement : rien à signaler', () => {
    const wrapper = mount(CoherencePanel, { props: { data: { title: 'La danse', issues: [] } } });
    expect(wrapper.find('.theatre-no-data').text()).toBe('✓ Rien à signaler.');
  });

  it('émet l’ouverture d’une fiche, d’un repère, et la correction', async () => {
    const wrapper = mount(CoherencePanel, { props: { data: { title: 'La danse', issues: ISSUES } } });

    await wrapper.find('.theatre-sheet-partner').trigger('click');
    await wrapper.find('.theatre-issue-go').trigger('click');
    await wrapper.find('.theatre-issue-fix').trigger('click');

    expect(wrapper.emitted('openCharacter')).toEqual([['PAUL']]);
    expect(wrapper.emitted('open')).toEqual([['S2.md', 7]]);
    expect(wrapper.find('.theatre-issue-fix').text()).toBe('Compléter la fiche de PAUL');
    expect(wrapper.emitted('fix')).toEqual([[ISSUES[3]]]);
  });
});
