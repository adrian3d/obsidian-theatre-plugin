import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import SaveVersion from '../../../src/components/SaveVersion.vue';

function mountDialog(initialLabel = 'Version du 2 décembre') {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const wrapper = mount(SaveVersion, { props: { initialLabel, onConfirm, onCancel }, attachTo: document.body });
  return { wrapper, onConfirm, onCancel };
}

const labelInput = (w: VueWrapper) => w.find('input[type="text"]');

describe('SaveVersion', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('affiche le titre, l\'explication et le libellé du champ', () => {
    const { wrapper } = mountDialog();

    expect(wrapper.find('h3').text()).toBe('Enregistrer une version de la pièce');
    expect(wrapper.find('.theatre-hint').text())
      .toBe('La pièce entière est figée telle qu’elle est maintenant, dans le dossier Versions.');
    expect(wrapper.find('.theatre-modal-label').text()).toBe('Nom de la version');
  });

  it('pré-remplit le nom de la version', () => {
    const { wrapper } = mountDialog('Avant les coupes');

    expect((labelInput(wrapper).element as HTMLInputElement).value).toBe('Avant les coupes');
  });

  it('enregistre le nom nettoyé par « Enregistrer »', async () => {
    const { wrapper, onConfirm } = mountDialog();

    await labelInput(wrapper).setValue('  Lecture du 3 mars ');
    await wrapper.find('button.theatre-confirm-btn').trigger('click');

    expect(wrapper.find('button.theatre-confirm-btn').text()).toBe('Enregistrer');
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onConfirm).toHaveBeenCalledWith('Lecture du 3 mars');
  });

  it('enregistre avec Entrée dans le champ', async () => {
    const { wrapper, onConfirm } = mountDialog('Avant les coupes');

    await labelInput(wrapper).trigger('keydown', { key: 'Enter' });

    expect(onConfirm).toHaveBeenCalledWith('Avant les coupes');
  });

  it('n\'enregistre rien avec un nom vide', async () => {
    const { wrapper, onConfirm } = mountDialog();

    await labelInput(wrapper).setValue('   ');
    await labelInput(wrapper).trigger('keydown', { key: 'Enter' });
    await wrapper.find('button.theatre-confirm-btn').trigger('click');

    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('annule par le bouton « Annuler »', async () => {
    const { wrapper, onConfirm, onCancel } = mountDialog();

    await wrapper.find('button.theatre-cancel-btn').trigger('click');

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('place le curseur dans le nom, texte sélectionné, peu après l\'ouverture', () => {
    vi.useFakeTimers();
    const { wrapper } = mountDialog('v2');

    vi.advanceTimersByTime(60);

    const input = labelInput(wrapper).element as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 2]);
  });
});
