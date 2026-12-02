import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import RelationMatrix from '../../../src/components/RelationMatrix.vue';
import type { MatrixData } from '../../../src/relations-query';

const DATA: MatrixData = {
  title: 'Hamlet',
  characters: ['HAMLET', 'OPHÉLIE'],
  scenes: [{ title: 'Acte I › Scène 1', file: 'S1.md', line: null }, { title: 'Acte I › Scène 2', file: 'S2.md', line: null }],
  links: [],
  steps: [
    { scene: -1, sceneTitle: 'Au lever du rideau', from: 'HAMLET', to: 'OPHÉLIE', mutual: false, nature: 'amour', note: '', file: 'H.md', line: null, absent: [] },
    { scene: 1, sceneTitle: 'Acte I › Scène 2', from: 'HAMLET', to: 'OPHÉLIE', mutual: false, nature: 'rejet', note: '', file: 'S2.md', line: 6, absent: [] },
  ],
  replies: { HAMLET: [1, 1], OPHÉLIE: [1, 1] },
  sequences: [['HAMLET', 'OPHÉLIE'], ['OPHÉLIE', 'HAMLET', 'OPHÉLIE']],
};

describe('RelationMatrix', () => {
  it('s’ouvre sur la fin de la pièce : rapport en vigueur, scènes et répliques', () => {
    const wrapper = mount(RelationMatrix, { props: { data: DATA } });

    expect(wrapper.find('.theatre-matrix-moment strong').text()).toBe('Acte I › Scène 2');
    const cells = wrapper.findAll('tbody tr')[0].findAll('td');
    expect(cells[1].find('.theatre-matrix-rapport').text()).toBe('rejet');
    expect(cells[1].find('.theatre-matrix-counts').text()).toBe('2 sc. · 3 rép.');
    expect(cells[0].classes()).toContain('theatre-matrix-self');
  });

  it('le curseur remonte le temps : au lever du rideau, le rapport initial seul', async () => {
    const wrapper = mount(RelationMatrix, { props: { data: DATA } });

    await wrapper.find('input[type=range]').setValue('-1');

    expect(wrapper.find('.theatre-matrix-moment strong').text()).toBe('Au lever du rideau');
    const cell = wrapper.findAll('tbody tr')[0].findAll('td')[1];
    expect(cell.find('.theatre-matrix-rapport').text()).toBe('amour');
    expect(cell.find('.theatre-matrix-counts').exists()).toBe(false);
  });

  it('un clic sur le rapport ouvre son repère ; « Carte à ce moment » envoie le moment choisi', async () => {
    const onOpenStep = vi.fn();
    const onCanvas = vi.fn();
    const wrapper = mount(RelationMatrix, { props: { data: DATA, canvas: true, onOpenStep, onCanvas } });

    await wrapper.find('.theatre-matrix-rapport').trigger('click');
    await wrapper.find('input[type=range]').setValue('0');
    await wrapper.findAll('.theatre-refresh-btn')[0].trigger('click');

    expect(onOpenStep).toHaveBeenCalledWith('S2.md', 6);
    expect(onCanvas).toHaveBeenCalledWith(0);
  });

  it('sans Canvas actif, pas de bouton de carte', () => {
    const wrapper = mount(RelationMatrix, { props: { data: DATA } });
    expect(wrapper.findAll('.theatre-refresh-btn').map(b => b.text())).toEqual(['↻ Actualiser']);
  });
});
