import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import RapportForm from '../../../src/components/RapportForm.vue';
import AddLinkForm from '../../../src/components/AddLinkForm.vue';
import { LINK_CHOICES } from '../../../src/relation-ops';

describe('RapportForm', () => {
  const mountForm = (onConfirm = vi.fn()) => mount(RapportForm, {
    props: { characters: ['HAMLET', 'OPHÉLIE', 'GERTRUDE'], sceneCharacters: ['OPHÉLIE', 'HAMLET'], natures: ['amour', 'rejet'], initialFrom: 'HAMLET', onConfirm },
  });

  it('propose les personnages de la scène d’abord, puis les autres', () => {
    const wrapper = mountForm();
    const options = wrapper.findAll('select')[0].findAll('option').map(o => o.text());
    expect(options).toEqual(['OPHÉLIE', 'HAMLET', 'GERTRUDE']);
    expect((wrapper.findAll('select')[0].element as HTMLSelectElement).value).toBe('HAMLET');
    expect(wrapper.findAll('select')[0].attributes('data-modal-autofocus')).toBeDefined();
  });

  it('propose les rapports déjà employés', () => {
    const wrapper = mountForm();
    expect(wrapper.findAll('datalist option').map(o => o.attributes('value'))).toEqual(['amour', 'rejet']);
  });

  it('envoie le rapport : de, sens, vers, nature et phrase nettoyées', async () => {
    const onConfirm = vi.fn();
    const wrapper = mountForm(onConfirm);

    await wrapper.findAll('select')[1].setValue('OPHÉLIE');
    await wrapper.find('button.theatre-rapport-mutual').trigger('click');
    await wrapper.find('input[list]').setValue('  désarroi ');
    await wrapper.find('input.theatre-rapport-note').setValue(' Ils se perdent. ');
    await wrapper.find('.theatre-confirm-btn').trigger('click');

    expect(onConfirm).toHaveBeenCalledWith({ from: 'HAMLET', to: 'OPHÉLIE', mutual: true, nature: 'désarroi', note: 'Ils se perdent.' });
  });

  it('refuse un rapport sans nature ou d’un personnage avec lui-même', async () => {
    const onConfirm = vi.fn();
    const wrapper = mountForm(onConfirm);

    await wrapper.findAll('select')[1].setValue('HAMLET');
    await wrapper.find('input[list]').setValue('amour');
    expect((wrapper.find('.theatre-confirm-btn').element as HTMLButtonElement).disabled).toBe(true);
    await wrapper.findAll('select')[1].setValue('OPHÉLIE');
    await wrapper.find('input[list]').setValue('');
    expect((wrapper.find('.theatre-confirm-btn').element as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('AddLinkForm', () => {
  it('écrit « A est … de B » et l’envoie', async () => {
    const onConfirm = vi.fn();
    const wrapper = mount(AddLinkForm, { props: { characters: ['HAMLET', 'GERTRUDE'], choices: LINK_CHOICES, initialFrom: 'HAMLET', onConfirm } });

    const selects = wrapper.findAll('select');
    expect(selects[0].attributes('data-modal-autofocus')).toBeDefined();
    expect(selects[1].findAll('option').map(o => o.text())).toEqual(['enfant de', 'parent de', 'conjoint de', 'frère ou sœur de', 'lié à']);
    await selects[2].setValue('GERTRUDE');
    await wrapper.find('.theatre-confirm-btn').trigger('click');

    expect(onConfirm).toHaveBeenCalledWith({ from: 'HAMLET', choice: 0, to: 'GERTRUDE' });
  });

  it('refuse un lien d’un personnage avec lui-même', async () => {
    const wrapper = mount(AddLinkForm, { props: { characters: ['HAMLET', 'GERTRUDE'], choices: LINK_CHOICES, initialFrom: 'HAMLET' } });
    await wrapper.findAll('select')[2].setValue('HAMLET');
    expect((wrapper.find('.theatre-confirm-btn').element as HTMLButtonElement).disabled).toBe(true);
  });
});
