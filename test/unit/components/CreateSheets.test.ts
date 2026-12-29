import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import CreateSheets from '../../../src/components/CreateSheets.vue';

const MISSING = [{ name: 'OPHÉLIE', replies: 12 }, { name: 'LE GARDE', replies: 1 }, { name: 'UN PAGE', replies: 0 }];

describe('CreateSheets', () => {
  it('coche toutes les fiches manquantes, avec leurs répliques', () => {
    const wrapper = mount(CreateSheets, { props: { missing: MISSING, outdated: 0 } });

    const choices = wrapper.findAll('.theatre-sheet-choice');
    expect(choices.map(c => [c.find('.theatre-choice-name').text(), c.find('.theatre-sheet-choice-replies').text()])).toEqual([
      ['OPHÉLIE', '12 répl.'], ['LE GARDE', '1 répl.'], ['UN PAGE', 'muet'],
    ]);
    expect(wrapper.findAll<HTMLInputElement>('input[type="checkbox"]').map(i => i.element.checked)).toEqual([true, true, true]);
    expect(wrapper.findAll('input[type="checkbox"]')[0].attributes('data-modal-autofocus')).toBeDefined();
    expect(wrapper.findAll('input[type="checkbox"]')[1].attributes('data-modal-autofocus')).toBeUndefined();
    expect(wrapper.find('h3').text()).toBe('Créer et compléter les fiches personnages');
    expect(wrapper.find('.theatre-confirm-btn').text()).toBe('Créer');
    expect(wrapper.find('.theatre-sheet-outdated').exists()).toBe(false);
  });

  it('émet les seuls personnages cochés, dans l’ordre de la liste', async () => {
    const wrapper = mount(CreateSheets, { props: { missing: MISSING, outdated: 0 } });

    await wrapper.findAll('input[type="checkbox"]')[1].setValue(false);
    await wrapper.find('.theatre-confirm-btn').trigger('click');

    expect(wrapper.emitted('confirm')).toEqual([[['OPHÉLIE', 'UN PAGE']]]);
  });

  it('tout décoché : bouton désactivé, sauf s’il reste d’anciennes fiches à compléter', async () => {
    const wrapper = mount(CreateSheets, { props: { missing: MISSING.slice(1, 2), outdated: 0 } });
    await wrapper.find('input[type="checkbox"]').setValue(false);
    expect(wrapper.find('.theatre-confirm-btn').attributes('disabled')).toBeDefined();

    const withOld = mount(CreateSheets, { props: { missing: MISSING.slice(1, 2), outdated: 2 } });
    await withOld.find('input[type="checkbox"]').setValue(false);
    expect(withOld.find('.theatre-sheet-outdated').text()).toBe('2 anciennes fiches recevront le bloc « Dans la pièce ».');
    expect(withOld.find('.theatre-confirm-btn').attributes('disabled')).toBeUndefined();
    await withOld.find('.theatre-confirm-btn').trigger('click');
    expect(withOld.emitted('confirm')).toEqual([[[]]]);
  });

  it('Entrée valide depuis une case ; Annuler émet l’annulation', async () => {
    const wrapper = mount(CreateSheets, { props: { missing: MISSING, outdated: 0 } });
    await wrapper.find('input[type="checkbox"]').trigger('keydown', { key: 'Enter' });
    expect(wrapper.emitted('confirm')).toHaveLength(1);
    await wrapper.find('.theatre-cancel-btn').trigger('click');
    expect(wrapper.emitted('cancel')).toHaveLength(1);
  });
});
