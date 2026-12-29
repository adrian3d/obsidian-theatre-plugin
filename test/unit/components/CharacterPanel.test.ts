import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import CharacterPanel from '../../../src/components/CharacterPanel.vue';
import type { CharacterCard } from '../../../src/character-card';
import type { RapportStep } from '../../../src/relations';

const step = (from: string, to: string, nature: string, mutual = false): RapportStep =>
  ({ scene: 1, sceneTitle: 'I › 2', from, to, mutual, nature, note: 'Au couvent.', file: 'S2.md', line: 7 });

const CARD: CharacterCard = {
  name: 'HAMLET', hue: 120, description: 'prince de Danemark', properties: [{ label: 'Âge', value: '30' }],
  sheet: null, replies: 1, present: 1, sceneCount: 3, scene: 'I › 2',
  links: [{ kind: 'parents', label: 'Parents', names: ['GERTRUDE'] }],
  rapports: [
    { partner: 'OPHÉLIE', toward: step('HAMLET', 'OPHÉLIE', 'rejet'), from: step('OPHÉLIE', 'HAMLET', 'désarroi') },
    { partner: 'HORATIO', toward: step('HAMLET', 'HORATIO', 'amitié', true), from: null },
  ],
  recent: [{ scene: 'I › 1', lines: ['Être,', 'ou ne pas être.'], order: 0, line: 4 }],
};

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

describe('CharacterPanel', () => {
  it('sans personnage, invite à placer le curseur dans une réplique', () => {
    const wrapper = mount(CharacterPanel, { props: { card: null, message: null } });
    expect(wrapper.find('.theatre-no-data').text()).toBe('Placez le curseur dans une réplique.');
  });

  it('présente le personnage : nom en couleur, description, propriétés, présence, liens', () => {
    const wrapper = mount(CharacterPanel, { props: { card: CARD, message: null } });

    const name = wrapper.find('.theatre-panel-name');
    expect(name.text()).toBe('HAMLET');
    expect(name.classes()).toContain('theatre-colored');
    expect(name.attributes('style')).toContain('--theatre-hue: 120');
    expect(wrapper.find('.theatre-panel-description').text()).toBe('prince de Danemark');
    expect(squash(wrapper.find('.theatre-panel-properties').text())).toBe('Âge30');
    expect(wrapper.find('.theatre-panel-stats').text()).toBe('1 réplique · 1 scène sur 3');
    expect(squash(wrapper.find('.theatre-sheet-links').text())).toBe('ParentsGERTRUDE');
    expect(wrapper.find('.theatre-panel-sheet').text()).toBe('Créer la fiche');
  });

  it('rapports en vigueur dans la scène du curseur, dans les deux sens, et répliques précédentes', () => {
    const wrapper = mount(CharacterPanel, { props: { card: CARD, message: null } });

    expect(wrapper.find('.theatre-panel-section h4').text()).toBe('Rapports dans cette scène');
    expect(wrapper.findAll('.theatre-sheet-step').map(b => b.text())).toEqual(['→ rejet', '← désarroi', '↔ amitié']);
    expect(wrapper.find('.theatre-sheet-step').attributes('title')).toBe('I › 2 — Au couvent.');
    expect(wrapper.findAll('.theatre-panel-reply-line').map(l => l.text())).toEqual(['Être,', 'ou ne pas être.']);
  });

  it('avant la première scène, les rapports sont ceux du lever du rideau', () => {
    const wrapper = mount(CharacterPanel, { props: { card: { ...CARD, scene: null }, message: null } });
    expect(wrapper.find('.theatre-panel-section h4').text()).toBe('Rapports au lever du rideau');
  });

  it('émet l’ouverture de la fiche, d’un partenaire, d’un repère et d’une réplique', async () => {
    const wrapper = mount(CharacterPanel, { props: { card: CARD, message: null } });

    await wrapper.find('.theatre-panel-sheet').trigger('click');
    await wrapper.find('.theatre-sheet-rapport-partner').trigger('click');
    await wrapper.find('.theatre-sheet-step').trigger('click');
    const reply = wrapper.find('.theatre-panel-reply-button');
    expect(reply.element.tagName).toBe('BUTTON');
    expect(reply.attributes('type')).toBe('button');
    await reply.trigger('click');

    expect(wrapper.emitted('openSheet')).toEqual([['HAMLET']]);
    expect(wrapper.emitted('openCharacter')).toEqual([['OPHÉLIE']]);
    expect(wrapper.emitted('openStep')).toEqual([['S2.md', 7]]);
    expect(wrapper.emitted('openReply')).toEqual([[0, 4]]);
  });
});
