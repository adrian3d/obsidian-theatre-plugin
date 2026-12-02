import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import NewScene from '../../../src/components/NewScene.vue';

interface Options {
  folderLabel?: string;
  suggestedName?: string;
  afterLabel?: string | null;
  suggestedNameAfter?: string | null;
  characters?: string[];
}

function mountDialog(o: Options = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const wrapper = mount(NewScene, {
    props: {
      folderLabel:        o.folderLabel ?? 'Hamlet/Acte I',
      suggestedName:      o.suggestedName ?? 'Scène 5',
      afterLabel:         o.afterLabel ?? null,
      suggestedNameAfter: o.suggestedNameAfter ?? null,
      characters:         o.characters ?? [],
      onConfirm,
      onCancel,
    },
    attachTo: document.body,
  });
  return { wrapper, onConfirm, onCancel };
}

const AFTER = { afterLabel: 'Scène 2 - Le duel', suggestedNameAfter: 'Scène 3' };

const nameInput  = (w: VueWrapper) => w.findAll('input[type="text"]')[0];
const stageInput = (w: VueWrapper) => w.find('input[placeholder="Ex : Le rideau se lève. La scène est vide."]');
const afterBox   = (w: VueWrapper) => w.find('.theatre-after-option input[type="checkbox"]');
const nameValue  = (w: VueWrapper) => (nameInput(w).element as HTMLInputElement).value;
const selected   = (w: VueWrapper) => w.findAll('.theatre-char-selected').map(b => b.text());

describe('NewScene', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('affiche le titre et le dossier de destination : « Dans : Hamlet/Acte I »', () => {
    const { wrapper } = mountDialog();

    expect(wrapper.find('h3').text()).toBe('Nouvelle scène');
    expect(wrapper.find('.theatre-save-hint').text()).toBe('Dans : Hamlet/Acte I');
  });

  it('pré-remplit le nom avec le numéro suivant « Scène 5 »', () => {
    const { wrapper } = mountDialog();

    expect(nameValue(wrapper)).toBe('Scène 5');
  });

  it('crée la scène avec nom et didascalie nettoyés, sans personnage ni insertion', async () => {
    const { wrapper, onConfirm } = mountDialog();

    await nameInput(wrapper).setValue('  Scène 5 - Le spectre ');
    await stageInput(wrapper).setValue('  Le rideau se lève. ');
    await wrapper.find('button.theatre-confirm-btn').trigger('click');

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onConfirm).toHaveBeenCalledWith({ name: 'Scène 5 - Le spectre', stage: 'Le rideau se lève.', character: '', insertAfter: false });
  });

  it('crée la scène avec Entrée dans le nom', async () => {
    const { wrapper, onConfirm } = mountDialog();

    await nameInput(wrapper).trigger('keydown', { key: 'Enter' });

    expect(onConfirm).toHaveBeenCalledWith({ name: 'Scène 5', stage: '', character: '', insertAfter: false });
  });

  it('ne crée rien quand le nom est vide', async () => {
    const { wrapper, onConfirm } = mountDialog();

    await nameInput(wrapper).setValue('   ');
    await wrapper.find('button.theatre-confirm-btn').trigger('click');
    await nameInput(wrapper).trigger('keydown', { key: 'Enter' });

    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('annule par le bouton « Annuler »', async () => {
    const { wrapper, onConfirm, onCancel } = mountDialog();

    await wrapper.find('button.theatre-cancel-btn').trigger('click');

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  describe('premier personnage', () => {
    it('n\'apparaît pas sans personnage connu', () => {
      const { wrapper } = mountDialog({ characters: [] });

      expect(wrapper.text()).not.toContain('Premier personnage');
      expect(wrapper.find('.theatre-character-grid').exists()).toBe(false);
    });

    it('propose « — » (aucun, sélectionné par défaut) puis chaque personnage', () => {
      const { wrapper } = mountDialog({ characters: ['HAMLET', 'OPHÉLIE'] });

      expect(wrapper.text()).toContain('Premier personnage');
      const buttons = wrapper.findAll('.theatre-character-grid .theatre-character-btn');
      expect(buttons.map(b => b.text())).toEqual(['—', 'HAMLET', 'OPHÉLIE']);
      expect(buttons[0].attributes('title')).toBe('Aucun');
      expect(selected(wrapper)).toEqual(['—']);
    });

    it('sélectionne le personnage cliqué et le transmet à la création', async () => {
      const { wrapper, onConfirm } = mountDialog({ characters: ['HAMLET', 'OPHÉLIE'] });

      await wrapper.findAll('.theatre-character-btn')[2].trigger('click');
      await wrapper.find('button.theatre-confirm-btn').trigger('click');

      expect(selected(wrapper)).toEqual(['OPHÉLIE']);
      expect(onConfirm).toHaveBeenCalledWith({ name: 'Scène 5', stage: '', character: 'OPHÉLIE', insertAfter: false });
    });

    it('revient à aucun personnage avec « — »', async () => {
      const { wrapper, onConfirm } = mountDialog({ characters: ['HAMLET'] });

      await wrapper.findAll('.theatre-character-btn')[1].trigger('click');
      await wrapper.findAll('.theatre-character-btn')[0].trigger('click');
      await wrapper.find('button.theatre-confirm-btn').trigger('click');

      expect(selected(wrapper)).toEqual(['—']);
      expect(onConfirm).toHaveBeenCalledWith({ name: 'Scène 5', stage: '', character: '', insertAfter: false });
    });
  });

  describe('insertion après la scène active', () => {
    it('n\'est pas proposée sans scène active suivie d\'autres scènes', () => {
      const { wrapper } = mountDialog();

      expect(wrapper.find('.theatre-after-option').exists()).toBe(false);
    });

    it('est proposée, décochée, avec le nom de la scène active', () => {
      const { wrapper } = mountDialog(AFTER);

      expect(wrapper.find('.theatre-after-option').text())
        .toBe('Insérer après « Scène 2 - Le duel » (les scènes suivantes sont renumérotées)');
      expect((afterBox(wrapper).element as HTMLInputElement).checked).toBe(false);
    });

    it('cochée, propose le nom « Scène 3 » et le transmet avec insertAfter à vrai', async () => {
      const { wrapper, onConfirm } = mountDialog(AFTER);

      await afterBox(wrapper).setValue(true);
      await wrapper.find('button.theatre-confirm-btn').trigger('click');

      expect(nameValue(wrapper)).toBe('Scène 3');
      expect(onConfirm).toHaveBeenCalledWith({ name: 'Scène 3', stage: '', character: '', insertAfter: true });
    });

    it('décochée de nouveau, rend le nom de fin de dossier « Scène 5 »', async () => {
      const { wrapper } = mountDialog(AFTER);

      await afterBox(wrapper).setValue(true);
      await afterBox(wrapper).setValue(false);

      expect(nameValue(wrapper)).toBe('Scène 5');
    });

    it('ne touche plus au nom une fois que l\'utilisateur l\'a modifié', async () => {
      const { wrapper, onConfirm } = mountDialog(AFTER);

      await nameInput(wrapper).setValue('Le retour');
      await afterBox(wrapper).setValue(true);
      await wrapper.find('button.theatre-confirm-btn').trigger('click');

      expect(nameValue(wrapper)).toBe('Le retour');
      expect(onConfirm).toHaveBeenCalledWith({ name: 'Le retour', stage: '', character: '', insertAfter: true });
    });
  });

  it('place le curseur dans le nom, texte sélectionné, peu après l\'ouverture', () => {
    vi.useFakeTimers();
    const { wrapper } = mountDialog();

    vi.advanceTimersByTime(60);

    const input = nameInput(wrapper).element as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 'Scène 5'.length]);
  });
});
