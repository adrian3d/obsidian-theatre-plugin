import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import RelationMatrix from '../../../src/components/RelationMatrix.vue';
import type { MatrixData } from '../../../src/relations-query';

const DATA: MatrixData = {
  title: 'Hamlet',
  characters: ['HAMLET', 'OPHÉLIE'],
  groups: [null, null],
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
    expect(cells[1].find('.theatre-matrix-counts').text()).toBe('2 sc. · 3 répl.');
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
    await wrapper.findAll('.theatre-toolbar-btn')[0].trigger('click');

    expect(onOpenStep).toHaveBeenCalledWith('S2.md', 6);
    expect(onCanvas).toHaveBeenCalledWith(0);
  });

  it('ouvre une fiche depuis les boutons natifs des en-têtes et des lignes', async () => {
    const onOpenCharacter = vi.fn();
    const wrapper = mount(RelationMatrix, { props: { data: DATA, onOpenCharacter } });
    const column = wrapper.findAll('.theatre-matrix-head button')[1];
    const row = wrapper.find('tbody .theatre-presence-name button');

    expect(column.element.tagName).toBe('BUTTON');
    expect(column.attributes('type')).toBe('button');
    expect(column.attributes('aria-label')).toBe('Ouvrir la fiche de OPHÉLIE');
    expect(row.attributes('type')).toBe('button');
    await column.trigger('click');
    await row.trigger('click');

    expect(onOpenCharacter.mock.calls).toEqual([['OPHÉLIE'], ['HAMLET']]);
  });

  it('sans Canvas actif, pas de bouton de carte', () => {
    const wrapper = mount(RelationMatrix, { props: { data: DATA } });
    expect(wrapper.findAll('.theatre-toolbar-btn').map(b => b.text())).toEqual(['↻ Actualiser']);
  });
});

describe('RelationMatrix : groupes', () => {
  it('met côte à côte les personnages d’un même groupe, en lignes comme en colonnes, sous le nom du groupe', () => {
    const data: MatrixData = {
      ...DATA,
      characters: ['HAMLET', 'OPHÉLIE', 'GERTRUDE'],
      groups: ['Le château', null, 'Le château'],
      replies: { ...DATA.replies, GERTRUDE: [0, 0] },
    };
    const wrapper = mount(RelationMatrix, { props: { data } });

    expect(wrapper.findAll('.theatre-group-heads th').map(t => [t.text(), t.attributes('colspan') ?? null])).toEqual([
      ['', null], ['Le château', '2'], ['Sans groupe', '1'],
    ]);
    expect(wrapper.findAll('.theatre-matrix-head').map(h => h.text())).toEqual(['HAMLET', 'GERTRUDE', 'OPHÉLIE']);
    expect(wrapper.findAll('tbody .theatre-presence-name').map(h => h.text())).toEqual(['HAMLET', 'GERTRUDE', 'OPHÉLIE']);
    expect(wrapper.findAll('tbody tr')[2].classes()).toContain('theatre-group-top');
    expect(wrapper.findAll('tbody tr')[0].find('.theatre-matrix-rapport').text()).toBe('rejet');
  });

  const GROUPED: MatrixData = {
    ...DATA,
    characters: ['HAMLET', 'OPHÉLIE', 'GERTRUDE'],
    groups: ['Le château', 'Les Polonius', 'Le château'],
    replies: { ...DATA.replies, GERTRUDE: [0, 0] },
  };

  it('un camp face à un autre : les lignes d’un groupe, les colonnes d’un autre', async () => {
    const wrapper = mount(RelationMatrix, { props: { data: GROUPED } });

    await wrapper.find('select.theatre-group-from').setValue('le château');
    await wrapper.find('select.theatre-group-to').setValue('les polonius');

    expect(wrapper.findAll('tbody .theatre-presence-name').map(h => h.text())).toEqual(['HAMLET', 'GERTRUDE']);
    expect(wrapper.findAll('.theatre-matrix-head').map(h => h.text())).toEqual(['OPHÉLIE']);
    expect(wrapper.findAll('.theatre-group-heads th').map(t => t.text())).toEqual(['', 'Les Polonius']);
    expect(wrapper.find('.theatre-group-start').exists()).toBe(false);
    expect(wrapper.findAll('tbody tr')[0].find('.theatre-matrix-rapport').text()).toBe('rejet');
  });

  it('par groupe : une ligne et une colonne par camp, rapports, scènes et répliques entre camps', async () => {
    const wrapper = mount(RelationMatrix, { props: { data: GROUPED } });

    await wrapper.findAll('.theatre-choice')[1].trigger('click');

    expect(wrapper.find('select.theatre-group-from').exists()).toBe(false);
    expect(wrapper.findAll('thead .theatre-group-matrix-head').map(h => h.text())).toEqual(['Le château', 'Les Polonius']);
    const cell = wrapper.findAll('.theatre-group-matrix tbody tr')[0].findAll('td')[1];
    expect(cell.find('.theatre-group-nature').text()).toBe('rejet');
    expect(cell.find('.theatre-matrix-counts').text()).toBe('2 sc. · 3 répl.');
    expect(cell.attributes('title')).toContain('HAMLET → OPHÉLIE : rejet');
  });

  it('met à jour la vue par groupe quand le curseur temporel change', async () => {
    const wrapper = mount(RelationMatrix, { props: { data: GROUPED } });
    await wrapper.findAll('.theatre-choice')[1].trigger('click');
    await wrapper.find('input[type=range]').setValue('-1');

    const cell = wrapper.findAll('.theatre-group-matrix tbody tr')[0].findAll('td')[1];
    expect(cell.find('.theatre-group-nature').text()).toBe('amour');
    expect(cell.attributes('title')).toContain('HAMLET → OPHÉLIE : amour');
  });

  it('sans aucun groupe, ni ligne de groupes ni séparation', () => {
    const wrapper = mount(RelationMatrix, { props: { data: DATA } });
    expect(wrapper.find('.theatre-group-heads').exists()).toBe(false);
    expect(wrapper.find('.theatre-group-start').exists()).toBe(false);
    expect(wrapper.find('.theatre-group-filters').exists()).toBe(false);
  });
});

