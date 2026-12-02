import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import CharacterPresence from '../../../src/components/CharacterPresence.vue';
import type { CharacterSummary } from '../../../src/character-presence';

const HAMLET: CharacterSummary = {
  name: 'HAMLET', replies: 5, words: 150, duration: '1 min', present: 2, sceneCount: 3,
  scenes: [
    { index: 0, title: 'Acte I › Scène 1', replies: 2, words: 20 },
    { index: 2, title: 'Acte II › Scène 1', replies: 3, words: 130 },
  ],
  first: 'Acte I › Scène 1', last: 'Acte II › Scène 1',
  partners: [{ name: 'LAERTE', scenes: 2 }, { name: 'OPHÉLIE', scenes: 1 }],
};

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

describe('CharacterPresence', () => {
  it('résume répliques, mots, durée et présence', () => {
    const wrapper = mount(CharacterPresence, { props: { summary: HAMLET, message: null } });
    expect(squash(wrapper.find('.theatre-sheet-summary').text())).toBe('5 répliques · 150 mots · ≈ 1 min · 2 scènes sur 3');
    expect(squash(wrapper.find('.theatre-sheet-span').text())).toBe('De Acte I › Scène 1 à Acte II › Scène 1');
  });

  it('liste les scènes où il parle ; un clic ouvre la scène', async () => {
    const onOpenScene = vi.fn();
    const wrapper = mount(CharacterPresence, { props: { summary: HAMLET, message: null, onOpenScene } });

    const scenes = wrapper.findAll('.theatre-sheet-scene');
    await scenes[1].trigger('click');

    expect(scenes.map(s => [s.find('.theatre-sheet-scene-title').text(), s.find('.theatre-sheet-scene-count').text()]))
      .toEqual([['Acte I › Scène 1', '2 répl. · 20 mots'], ['Acte II › Scène 1', '3 répl. · 130 mots']]);
    expect(onOpenScene).toHaveBeenCalledWith(2);
  });

  it('liste ses partenaires ; un clic ouvre leur fiche', async () => {
    const onOpenCharacter = vi.fn();
    const wrapper = mount(CharacterPresence, { props: { summary: HAMLET, message: null, onOpenCharacter } });

    const partners = wrapper.findAll('.theatre-sheet-partner');
    await partners[1].trigger('click');

    expect(partners.map(p => squash(p.text()))).toEqual(['LAERTE (2 scènes)', 'OPHÉLIE (1 scène)']);
    expect(onOpenCharacter).toHaveBeenCalledWith('OPHÉLIE');
  });

  it('une seule scène : le dit, au singulier', () => {
    const one = { ...HAMLET, replies: 1, present: 1, scenes: [HAMLET.scenes[0]], last: HAMLET.first, partners: [] };
    const wrapper = mount(CharacterPresence, { props: { summary: one, message: null } });
    expect(squash(wrapper.find('.theatre-sheet-summary').text())).toBe('1 réplique · 150 mots · ≈ 1 min · 1 scène sur 3');
    expect(squash(wrapper.find('.theatre-sheet-span').text())).toBe('Dans Acte I › Scène 1');
    expect(wrapper.find('.theatre-sheet-partner').exists()).toBe(false);
  });

  it('affiche le message à la place, et rien pendant le chargement', () => {
    const message = mount(CharacterPresence, { props: { summary: null, message: 'Cette fiche n’est rangée avec aucune pièce.' } });
    const loading = mount(CharacterPresence, { props: { summary: null, message: null } });
    expect(message.find('.theatre-no-data').text()).toBe('Cette fiche n’est rangée avec aucune pièce.');
    expect(loading.text()).toBe('');
  });

  it('un rôle muet : son message, sans résumé', () => {
    const mute = { ...HAMLET, name: 'SPECTRE', replies: 0, present: 0, scenes: [], partners: [], first: null, last: null, message: 'SPECTRE ne parle dans aucune scène de la pièce.' };
    const wrapper = mount(CharacterPresence, { props: { summary: mute, message: null } });
    expect(wrapper.find('.theatre-no-data').text()).toBe('SPECTRE ne parle dans aucune scène de la pièce.');
    expect(wrapper.find('.theatre-sheet-summary').exists()).toBe(false);
  });
});
