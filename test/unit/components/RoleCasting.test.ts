import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import RoleCasting from '../../../src/components/RoleCasting.vue';
import type { CastingData } from '../../../src/casting-query';

const cell = (replies: number, roles: string[], issue: CastingData['actors'][number]['cells'][number]['issue'] = null) => ({ replies, roles, issue });

const DATA: CastingData = {
  title:  'Hamlet',
  page:   'H/Carnet/Répartition des rôles.md',
  pages:  [{ path: 'H/Carnet/Répartition des rôles.md', name: 'Répartition des rôles' }, { path: 'H/Carnet/Répartition des rôles 2.md', name: 'Répartition des rôles 2' }],
  scenes: [{ short: '1', title: 'Acte I › Scène 1', replies: 3 }, { short: '2', title: 'Acte I › Scène 2', replies: 2 }],
  acts:   [{ title: 'Acte I', span: 2 }],
  roles:  [
    { name: 'HAMLET', hue: 200, actor: 'Camille', replies: 2 },
    { name: 'LE SPECTRE', hue: null, actor: 'Marc', replies: 1 },
    { name: 'POLONIUS', hue: null, actor: 'Marc', replies: 2 },
    { name: 'YORICK', hue: null, actor: null, replies: 0 },
  ],
  actors: [
    { name: 'Marc', roles: ['LE SPECTRE', 'POLONIUS'], replies: 3, words: 30, duration: '< 1 min', scenes: 2, pct: 60, width: 100, cells: [cell(2, ['LE SPECTRE', 'POLONIUS'], 'together'), cell(1, ['POLONIUS'])] },
    { name: 'Camille', roles: ['HAMLET'], replies: 2, words: 20, duration: '< 1 min', scenes: 1, pct: 40, width: 67, cells: [cell(1, ['HAMLET']), cell(0, [])] },
  ],
  issues:  [{ kind: 'together', message: 'Marc joue LE SPECTRE et POLONIUS, qui se donnent la réplique.', scene: 0 }],
  unknown: ['FANTÔME'],
};

describe('RoleCasting', () => {
  it('liste les rôles avec leur comédien, propose les comédiens déjà choisis', () => {
    const wrapper = mount(RoleCasting, { props: { data: DATA } });

    const inputs = wrapper.findAll<HTMLInputElement>('.theatre-casting-actor');
    expect(inputs.map(i => i.element.value)).toEqual(['Camille', 'Marc', 'Marc', '']);
    expect(wrapper.findAll('datalist option').map(o => o.attributes('value'))).toEqual(['Camille', 'Marc']);
    expect(wrapper.find('.theatre-casting-roles .theatre-colored').text()).toBe('HAMLET');
    expect(wrapper.find('.theatre-casting-unknown').text()).toBe('Absents de la pièce, mais encore dans la page : FANTÔME.');
  });

  it('émet le comédien saisi pour un rôle', async () => {
    const wrapper = mount(RoleCasting, { props: { data: DATA } });
    const input = wrapper.findAll('.theatre-casting-actor')[3];
    await input.setValue('Zoé');
    expect(wrapper.emitted('assign')).toEqual([['YORICK', 'Zoé']]);
  });

  it('signale les conflits et ouvre leur scène', async () => {
    const wrapper = mount(RoleCasting, { props: { data: DATA } });

    expect(wrapper.find('.theatre-coherence-count').text()).toBe('1 incohérence');
    const issue = wrapper.find('.theatre-casting-issues .theatre-issue');
    expect(issue.classes()).toContain('theatre-issue-error');
    expect(issue.find('.theatre-issue-severity').text()).toBe('Incohérent');
    await issue.find('.theatre-issue-go').trigger('click');
    expect(wrapper.emitted('openScene')).toEqual([[0]]);
  });

  it('sans conflit : rien à signaler', () => {
    const wrapper = mount(RoleCasting, { props: { data: { ...DATA, issues: [] } } });
    expect(wrapper.find('.theatre-casting-issues .theatre-no-data').text()).toBe('✓ Aucun comédien n’est attendu deux fois en scène.');
  });

  it('montre les statistiques par comédien et les rôles sans comédien', () => {
    const wrapper = mount(RoleCasting, { props: { data: DATA } });

    const rows = wrapper.findAll('.theatre-casting-actors tbody tr');
    expect(rows.map(r => r.findAll('td').slice(0, 5).map(td => td.text()))).toEqual([
      ['Marc', 'LE SPECTRE, POLONIUS', '3', '2', '60%'],
      ['Camille', 'HAMLET', '2', '1', '40%'],
    ]);
    expect(wrapper.find('.theatre-total').text()).toBe('2 comédiens pour 3 rôles · sans comédien : YORICK');
  });

  it('grille de présence : conflit en couleur, scène ouverte au clic', async () => {
    const wrapper = mount(RoleCasting, { props: { data: DATA } });

    const cells = wrapper.findAll('.theatre-casting-grid tbody tr')[0].findAll('td');
    expect(cells[0].classes()).toContain('theatre-casting-together');
    expect(cells[0].attributes('title')).toBe('Marc — Acte I › Scène 1 : LE SPECTRE, POLONIUS (2 répliques)');
    const sceneButton = cells[1].find('button');
    expect(sceneButton.element.tagName).toBe('BUTTON');
    expect(sceneButton.attributes('type')).toBe('button');
    await sceneButton.trigger('click');
    expect(wrapper.emitted('openScene')).toEqual([[1]]);
  });

  it('change d’hypothèse, en crée une, ouvre la page', async () => {
    const wrapper = mount(RoleCasting, { props: { data: DATA } });

    await wrapper.find('.theatre-casting-page').setValue('H/Carnet/Répartition des rôles 2.md');
    await wrapper.find('.theatre-casting-copy').trigger('click');
    await wrapper.find('.theatre-casting-open').trigger('click');

    expect(wrapper.emitted('selectPage')).toEqual([['H/Carnet/Répartition des rôles 2.md']]);
    expect(wrapper.emitted('copyPage')).toHaveLength(1);
    expect(wrapper.emitted('openPage')).toHaveLength(1);
  });

  it('sans page : explique où vont les choix, sans bouton de page', () => {
    const wrapper = mount(RoleCasting, { props: { data: { ...DATA, page: null, pages: [], actors: [], issues: [] } } });

    expect(wrapper.find('.theatre-hint').text()).toContain('page « Répartition des rôles » du carnet');
    expect(wrapper.find('.theatre-casting-copy').exists()).toBe(false);
    expect(wrapper.find('.theatre-casting-issues').exists()).toBe(false);
  });
});
