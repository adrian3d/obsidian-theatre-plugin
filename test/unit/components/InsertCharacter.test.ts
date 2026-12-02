import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import InsertCharacter from '../../../src/components/InsertCharacter.vue';
import type { CharacterChoice } from '../../../src/characters';

function mountDialog(characters: CharacterChoice[] = [], onSelect = vi.fn()) {
  const wrapper = mount(InsertCharacter, { props: { characters, onSelect }, attachTo: document.body });
  return { wrapper, onSelect };
}

const CAST: CharacterChoice[] = [
  { name: 'HAMLET', description: 'prince de Danemark', predicted: true },
  { name: 'OPHÉLIE', predicted: true },
  { name: 'POLONIUS', description: 'chambellan', predicted: false },
  { name: 'LAERTE', predicted: false },
];

describe('InsertCharacter', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('affiche le titre « Insérer une réplique »', () => {
    const { wrapper } = mountDialog();

    expect(wrapper.find('h3').text()).toBe('Insérer une réplique');
  });

  it('affiche un bouton par personnage de la pièce, dans l\'ordre reçu', () => {
    const { wrapper } = mountDialog(CAST);

    expect(wrapper.text()).toContain('Personnages de la pièce :');
    expect(wrapper.findAll('.theatre-character-grid .theatre-character-btn').map(b => b.text()))
      .toEqual(['HAMLET', 'OPHÉLIE', 'POLONIUS', 'LAERTE']);
  });

  it('distingue les suivants probables par la classe theatre-char-predicted', () => {
    const { wrapper } = mountDialog(CAST);

    const predicted = wrapper.findAll('.theatre-character-btn')
      .filter(b => b.classes('theatre-char-predicted'))
      .map(b => b.text());
    expect(predicted).toEqual(['HAMLET', 'OPHÉLIE']);
  });

  it('donne en infobulle « Suivant probable », suivi de la description quand elle existe', () => {
    const { wrapper } = mountDialog(CAST);

    const titles = wrapper.findAll('.theatre-character-btn').map(b => b.attributes('title'));
    expect(titles).toEqual([
      'Suivant probable — prince de Danemark',
      'Suivant probable',
      'chambellan',
      undefined,
    ]);
  });

  it('transmet le nom du personnage cliqué tel quel', async () => {
    const { wrapper, onSelect } = mountDialog(CAST);

    await wrapper.findAll('.theatre-character-btn')[2].trigger('click');

    expect(onSelect).toHaveBeenCalledOnce();
    expect(onSelect).toHaveBeenCalledWith('POLONIUS');
  });

  it('masque la grille des personnages quand la pièce n\'en a aucun', () => {
    const { wrapper } = mountDialog([]);

    expect(wrapper.text()).not.toContain('Personnages de la pièce :');
    expect(wrapper.find('.theatre-character-grid').exists()).toBe(false);
    expect(wrapper.text()).toContain('Nouveau personnage :');
  });

  it('insère un nouveau personnage en capitales françaises avec Entrée : « ophélie » donne « OPHÉLIE »', async () => {
    const { wrapper, onSelect } = mountDialog();
    const input = wrapper.find('input.theatre-character-input');

    await input.setValue('  ophélie ');
    await input.trigger('keydown', { key: 'Enter' });

    expect(onSelect).toHaveBeenCalledWith('OPHÉLIE');
  });

  it('insère le nouveau personnage par le bouton « Insérer → »', async () => {
    const { wrapper, onSelect } = mountDialog(CAST);

    await wrapper.find('input.theatre-character-input').setValue('le spectre');
    await wrapper.find('button.theatre-confirm-btn').trigger('click');

    expect(wrapper.find('button.theatre-confirm-btn').text()).toBe('Insérer →');
    expect(onSelect).toHaveBeenCalledWith('LE SPECTRE');
  });

  it('n\'insère rien quand le nom saisi est vide ou fait d\'espaces', async () => {
    const { wrapper, onSelect } = mountDialog();
    const input = wrapper.find('input.theatre-character-input');

    await input.setValue('   ');
    await input.trigger('keydown', { key: 'Enter' });
    await wrapper.find('button.theatre-confirm-btn').trigger('click');

    expect(onSelect).not.toHaveBeenCalled();
  });

  it('propose le champ avec le texte indicatif « NOM DU PERSONNAGE »', () => {
    const { wrapper } = mountDialog();

    expect(wrapper.find('input.theatre-character-input').attributes('placeholder')).toBe('NOM DU PERSONNAGE');
  });

  it('place le curseur dans le champ du nouveau personnage peu après l\'ouverture', () => {
    vi.useFakeTimers();
    const { wrapper } = mountDialog(CAST);

    vi.advanceTimersByTime(60);

    expect(document.activeElement).toBe(wrapper.find('input.theatre-character-input').element);
  });
});
