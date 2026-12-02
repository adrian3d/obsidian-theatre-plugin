import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import RenameCharacter from '../../../src/components/RenameCharacter.vue';

const CAST = [
  { name: 'HAMLET', count: 12 },
  { name: 'OPHÉLIE', count: 1 },
  { name: 'POLONIUS', count: 0 },
];

function mountDialog(o: { characters?: typeof CAST; initialFrom?: string; initialTo?: string; onConfirm?: ReturnType<typeof vi.fn> } = {}) {
  const onConfirm = o.onConfirm ?? vi.fn();
  const onCancel = vi.fn();
  const wrapper = mount(RenameCharacter, {
    props: {
      characters:  o.characters ?? CAST,
      initialFrom: o.initialFrom ?? 'HAMLET',
      initialTo:   o.initialTo ?? '',
      onConfirm,
      onCancel,
    },
    attachTo: document.body,
  });
  return { wrapper, onConfirm, onCancel };
}

const toInput   = (w: VueWrapper) => w.find('input[type="text"]');
const confirmBt = (w: VueWrapper) => w.find('button.theatre-confirm-btn');
const selected  = (w: VueWrapper) => w.findAll('.is-selected').map(b => b.text());
const disabled  = (w: VueWrapper) => (confirmBt(w).element as HTMLButtonElement).disabled;

describe('RenameCharacter', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('affiche le titre et un bouton par personnage avec son nombre de répliques en infobulle', () => {
    const { wrapper } = mountDialog();

    expect(wrapper.find('h3').text()).toBe('Renommer un personnage');
    const buttons = wrapper.findAll('.theatre-choices .theatre-choice');
    expect(buttons.map(b => b.text())).toEqual(['HAMLET', 'OPHÉLIE', 'POLONIUS']);
    expect(buttons.map(b => b.attributes('title'))).toEqual(['12 répliques', '1 réplique', '0 réplique']);
  });

  it('sélectionne le personnage de départ « HAMLET »', () => {
    const { wrapper } = mountDialog({ initialFrom: 'HAMLET' });

    expect(selected(wrapper)).toEqual(['HAMLET']);
  });

  it('sélectionne le premier personnage quand aucun n\'est imposé', () => {
    const { wrapper } = mountDialog({ initialFrom: '' });

    expect(selected(wrapper)).toEqual(['HAMLET']);
  });

  it('pré-remplit le nouveau nom', () => {
    const { wrapper } = mountDialog({ initialTo: 'LE PRINCE' });

    expect((toInput(wrapper).element as HTMLInputElement).value).toBe('LE PRINCE');
  });

  it('change de personnage au clic', async () => {
    const { wrapper } = mountDialog();

    await wrapper.findAll('.theatre-choice')[1].trigger('click');

    expect(selected(wrapper)).toEqual(['OPHÉLIE']);
  });

  describe('bouton « Renommer »', () => {
    it('est désactivé tant que le nouveau nom est vide', async () => {
      const { wrapper } = mountDialog();

      await toInput(wrapper).setValue('   ');

      expect(confirmBt(wrapper).text()).toBe('Renommer');
      expect(disabled(wrapper)).toBe(true);
    });

    it('est désactivé quand le nouveau nom est identique à l\'ancien', async () => {
      const { wrapper } = mountDialog();

      await toInput(wrapper).setValue(' HAMLET ');

      expect(disabled(wrapper)).toBe(true);
    });

    it('est désactivé sans personnage à renommer', async () => {
      const { wrapper } = mountDialog({ characters: [], initialFrom: '' });

      await toInput(wrapper).setValue('LE PRINCE');

      expect(disabled(wrapper)).toBe(true);
    });

    it('est actif pour un nouveau nom différent', async () => {
      const { wrapper } = mountDialog();

      await toInput(wrapper).setValue('LE PRINCE');

      expect(disabled(wrapper)).toBe(false);
    });
  });

  it('renomme HAMLET en « LE PRINCE » (nom nettoyé), texte compris par défaut', async () => {
    const { wrapper, onConfirm } = mountDialog();

    await toInput(wrapper).setValue('  LE PRINCE ');
    await confirmBt(wrapper).trigger('click');

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onConfirm).toHaveBeenCalledWith({ from: 'HAMLET', to: 'LE PRINCE', alsoInText: true });
  });

  it('passe le nouveau nom en capitales, comme les autres fenêtres : « le prince » donne « LE PRINCE »', async () => {
    const { wrapper, onConfirm } = mountDialog();

    await toInput(wrapper).setValue('le prince');
    await confirmBt(wrapper).trigger('click');

    expect(toInput(wrapper).classes()).toContain('theatre-input-name');
    expect(onConfirm).toHaveBeenCalledWith({ from: 'HAMLET', to: 'LE PRINCE', alsoInText: true });
  });

  it('ne remplace que les noms de réplique quand l\'option du texte est décochée', async () => {
    const { wrapper, onConfirm } = mountDialog();
    const option = wrapper.find('.theatre-rename-option');

    await toInput(wrapper).setValue('LE PRINCE');
    await option.find('input[type="checkbox"]').setValue(false);
    await confirmBt(wrapper).trigger('click');

    expect(option.text()).toBe('Remplacer aussi le nom dans le texte (didascalies, répliques ; mot entier, même casse)');
    expect(onConfirm).toHaveBeenCalledWith({ from: 'HAMLET', to: 'LE PRINCE', alsoInText: false });
  });

  it('renomme avec Entrée dans le nouveau nom', async () => {
    const { wrapper, onConfirm } = mountDialog({ initialFrom: 'OPHÉLIE' });

    await toInput(wrapper).setValue('OFELIA');
    await toInput(wrapper).trigger('keydown', { key: 'Enter' });

    expect(onConfirm).toHaveBeenCalledWith({ from: 'OPHÉLIE', to: 'OFELIA', alsoInText: true });
  });

  it('ignore Entrée quand le nouveau nom n\'est pas valable', async () => {
    const { wrapper, onConfirm } = mountDialog();

    await toInput(wrapper).setValue('HAMLET');
    await toInput(wrapper).trigger('keydown', { key: 'Enter' });

    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('prévient de la fusion quand le nouveau nom est celui d\'un autre personnage', async () => {
    const { wrapper } = mountDialog();

    await toInput(wrapper).setValue('OPHÉLIE');

    expect(wrapper.find('.theatre-rename-warning').text())
      .toBe('OPHÉLIE existe déjà : les répliques de HAMLET lui seront attribuées.');
  });

  it('n\'affiche pas d\'avertissement de fusion pour un nom nouveau', async () => {
    const { wrapper } = mountDialog();

    await toInput(wrapper).setValue('LE PRINCE');

    expect(wrapper.find('.theatre-rename-warning').exists()).toBe(false);
  });

  it('n\'envoie le renommage qu\'une fois, même cliqué puis validé par Entrée', async () => {
    const onConfirm = vi.fn();
    const { wrapper } = mountDialog({ onConfirm });
    await toInput(wrapper).setValue('LE PRINCE');

    await confirmBt(wrapper).trigger('click');
    await toInput(wrapper).trigger('keydown', { key: 'Enter' });

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(disabled(wrapper)).toBe(true);
  });

  it('annule par le bouton « Annuler »', async () => {
    const { wrapper, onConfirm, onCancel } = mountDialog();

    await wrapper.find('button.theatre-cancel-btn').trigger('click');

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('place le curseur dans le nouveau nom, texte sélectionné, peu après l\'ouverture', () => {
    vi.useFakeTimers();
    const { wrapper } = mountDialog({ initialTo: 'HAMLET' });

    vi.advanceTimersByTime(60);

    const input = toInput(wrapper).element as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 6]);
  });
});
