import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import NewCarnetSheet from '../../../src/components/NewCarnetSheet.vue';
import { SHEET_CHOICES } from '../../../src/carnet';

function mountDialog(initialSheet = 'personnage') {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const wrapper = mount(NewCarnetSheet, { props: { sheets: SHEET_CHOICES, initialSheet, onConfirm, onCancel } });
  return { wrapper, onConfirm, onCancel };
}

const nameInput = (w: ReturnType<typeof mountDialog>['wrapper']) => w.find('input[type=text]');

describe('NewCarnetSheet', () => {
  it('propose les fiches personnage et les six genres du carnet, le genre reçu sélectionné', () => {
    const { wrapper } = mountDialog('theme');

    expect(wrapper.findAll('.theatre-character-btn').map(b => b.text())).toEqual(['Personnage', 'Lieu', 'Accessoire', 'Thème', 'Contexte', 'Documentation', 'Mise en scène']);
    expect(wrapper.find('.theatre-char-selected').text()).toBe('Thème');
  });

  it('crée une fiche du genre choisi avec le nom saisi, nettoyé', async () => {
    const { wrapper, onConfirm } = mountDialog();

    await wrapper.findAll('.theatre-character-btn')[2].trigger('click');
    await nameInput(wrapper).setValue('  Le glaive ');
    await wrapper.find('.theatre-confirm-btn').trigger('click');

    expect(onConfirm).toHaveBeenCalledWith({ sheet: 'accessoire', name: 'Le glaive' });
  });

  it('crée avec Entrée, et rien sans nom', async () => {
    const { wrapper, onConfirm } = mountDialog();

    await nameInput(wrapper).trigger('keydown', { key: 'Enter' });
    await nameInput(wrapper).setValue('Elseneur');
    await nameInput(wrapper).trigger('keydown', { key: 'Enter' });

    expect(onConfirm.mock.calls).toEqual([[{ sheet: 'personnage', name: 'Elseneur' }]]);
  });

  it('annule par « Annuler »', async () => {
    const { wrapper, onCancel } = mountDialog();
    await wrapper.find('.theatre-cancel-btn').trigger('click');
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
