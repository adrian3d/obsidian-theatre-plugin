import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import NewPlay from '../../../src/components/NewPlay.vue';

function mountDialog(initialAuthor = 'Adrian') {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const wrapper = mount(NewPlay, { props: { initialAuthor, onConfirm, onCancel }, attachTo: document.body });
  return { wrapper, onConfirm, onCancel };
}

const titleInput  = (w: VueWrapper) => w.find('input[placeholder="Ex : Les silences"]');
const authorInput = (w: VueWrapper) => w.find('input[placeholder="Votre nom"]');
const numbers     = (w: VueWrapper) => w.findAll('input.theatre-number-input');
const create      = (w: VueWrapper) => w.find('button.theatre-confirm-btn');

describe('NewPlay', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('affiche le titre « Nouvelle pièce de théâtre » et les libellés des champs', () => {
    const { wrapper } = mountDialog();

    expect(wrapper.find('h3').text()).toBe('Nouvelle pièce de théâtre');
    expect(wrapper.findAll('.theatre-modal-label').map(l => l.text())).toEqual([
      'Titre *',
      'Auteur',
      'Personnages (un par ligne, description après une virgule)',
      'Actes (0 = sans acte)',
      'Scènes par acte',
    ]);
  });

  it('pré-remplit l\'auteur avec le nom des réglages', () => {
    const { wrapper } = mountDialog('Marivaux');

    expect((authorInput(wrapper).element as HTMLInputElement).value).toBe('Marivaux');
  });

  it('propose un acte d\'une scène par défaut', () => {
    const { wrapper } = mountDialog();

    expect(numbers(wrapper).map(n => (n.element as HTMLInputElement).value)).toEqual(['1', '1']);
  });

  it('crée la pièce avec titre et auteur nettoyés, distribution sans lignes vides, actes et scènes', async () => {
    const { wrapper, onConfirm } = mountDialog();

    await titleInput(wrapper).setValue('  Les silences ');
    await authorInput(wrapper).setValue(' Jean Racine ');
    await wrapper.find('textarea.theatre-textarea').setValue('ALICE, sa sœur\n\n  BOB  \nCHARLIE\n');
    await numbers(wrapper)[0].setValue('2');
    await numbers(wrapper)[1].setValue('3');
    await create(wrapper).trigger('click');

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onConfirm).toHaveBeenCalledWith({ title: 'Les silences', author: 'Jean Racine', cast: ['ALICE, sa sœur', 'BOB', 'CHARLIE'], acts: 2, scenes: 3 });
  });

  it('crée la pièce avec Entrée dans le titre', async () => {
    const { wrapper, onConfirm } = mountDialog('');

    await titleInput(wrapper).setValue('Hamlet');
    await titleInput(wrapper).trigger('keydown', { key: 'Enter' });

    expect(onConfirm).toHaveBeenCalledWith({ title: 'Hamlet', author: '', cast: [], acts: 1, scenes: 1 });
  });

  it('accepte 0 acte pour une pièce sans acte', async () => {
    const { wrapper, onConfirm } = mountDialog();

    await titleInput(wrapper).setValue('Huis clos');
    await numbers(wrapper)[0].setValue('0');
    await numbers(wrapper)[1].setValue('5');
    await create(wrapper).trigger('click');

    expect(onConfirm).toHaveBeenCalledWith({ title: 'Huis clos', author: 'Adrian', cast: [], acts: 0, scenes: 5 });
  });

  it('ramène un nombre d\'actes négatif ou vide à 0 et un nombre de scènes nul ou vide à 1', async () => {
    const { wrapper, onConfirm } = mountDialog();
    await titleInput(wrapper).setValue('Huis clos');

    await numbers(wrapper)[0].setValue('-3');
    await numbers(wrapper)[1].setValue('0');
    await create(wrapper).trigger('click');
    await numbers(wrapper)[0].setValue('');
    await numbers(wrapper)[1].setValue('');
    await create(wrapper).trigger('click');

    expect(onConfirm.mock.calls.map(([spec]) => [spec.acts, spec.scenes])).toEqual([[0, 1], [0, 1]]);
  });

  it('refuse un titre vide : rien n\'est créé, le champ passe en rouge et reprend le focus', async () => {
    const { wrapper, onConfirm } = mountDialog();
    await titleInput(wrapper).setValue('   ');

    await create(wrapper).trigger('click');

    expect(onConfirm).not.toHaveBeenCalled();
    expect(titleInput(wrapper).classes()).toContain('theatre-input-invalid');
    expect(document.activeElement).toBe(titleInput(wrapper).element);
  });

  it('garde le titre en rouge une fois corrigé, jusqu\'à la création', async () => {
    const { wrapper } = mountDialog();
    await create(wrapper).trigger('click');

    await titleInput(wrapper).setValue('Les silences');

    // NOTE: comportement actuel discutable : l'erreur n'est jamais effacée, le champ reste rouge alors que le titre est valable.
    expect(titleInput(wrapper).classes()).toContain('theatre-input-invalid');
  });

  it('n\'affiche pas le titre en rouge avant une tentative de création', () => {
    const { wrapper } = mountDialog();

    expect(titleInput(wrapper).classes()).not.toContain('theatre-input-invalid');
  });

  it('annule par le bouton « Annuler »', async () => {
    const { wrapper, onConfirm, onCancel } = mountDialog();

    await wrapper.find('button.theatre-cancel-btn').trigger('click');

    expect(wrapper.find('button.theatre-cancel-btn').text()).toBe('Annuler');
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('libelle le bouton de création « Créer → »', () => {
    const { wrapper } = mountDialog();

    expect(create(wrapper).text()).toBe('Créer →');
  });

  it('place le curseur dans le titre peu après l\'ouverture', () => {
    vi.useFakeTimers();
    const { wrapper } = mountDialog();

    vi.advanceTimersByTime(60);

    expect(document.activeElement).toBe(titleInput(wrapper).element);
  });
});
