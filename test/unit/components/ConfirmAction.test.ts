import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import ConfirmAction from '../../../src/components/ConfirmAction.vue';

describe('ConfirmAction', () => {
  it('présente l’action, son détail, et émet la confirmation ou l’annulation', async () => {
    const wrapper = mount(ConfirmAction, {
      props: { title: 'Arbre', paragraphs: ['Avant.'], items: ['un', 'deux'], after: ['Après.'], confirmLabel: 'Ajouter' },
    });

    expect(wrapper.find('h3').text()).toBe('Arbre');
    expect(wrapper.findAll('li').map(l => l.text())).toEqual(['un', 'deux']);
    expect(wrapper.findAll('p').map(p => p.text())).toEqual(['Avant.', 'Après.']);

    await wrapper.find('.theatre-confirm-btn').trigger('click');
    await wrapper.find('.theatre-cancel-btn').trigger('click');
    expect(wrapper.find('.theatre-confirm-btn').text()).toBe('Ajouter');
    expect(wrapper.emitted('confirm')).toHaveLength(1);
    expect(wrapper.emitted('cancel')).toHaveLength(1);
  });
});
