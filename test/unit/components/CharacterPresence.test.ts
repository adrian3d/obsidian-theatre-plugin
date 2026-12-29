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
    const sceneButton = scenes[1].find('button');
    expect(sceneButton.element.tagName).toBe('BUTTON');
    expect(sceneButton.attributes('type')).toBe('button');
    await sceneButton.trigger('click');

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

describe('CharacterPresence : relations', () => {
  const step = (over: Partial<import('../../../src/relations').RapportStep>) => ({
    scene: 0, sceneTitle: 'Acte I › Scène 1', from: 'HAMLET', to: 'OPHÉLIE', mutual: false, nature: 'amour', note: '', file: 'S1.md', line: 3, absent: [], ...over,
  });

  it('affiche les liens par propriété ; un clic ouvre la fiche', async () => {
    const onOpenCharacter = vi.fn();
    const wrapper = mount(CharacterPresence, { props: { summary: HAMLET, message: null, onOpenCharacter, links: [{ kind: 'parents', label: 'Parents', names: ['GERTRUDE', 'CLAUDIUS'] }] } });

    const line = wrapper.find('.theatre-sheet-links');
    await line.findAll('button')[0].trigger('click');

    expect([line.find('.theatre-sheet-label').text(), ...line.findAll('button').map(b => b.text())]).toEqual(['Parents', 'GERTRUDE', 'CLAUDIUS']);
    expect(onOpenCharacter).toHaveBeenCalledWith('GERTRUDE');
  });

  it('dessine la frise : sens du rapport, nature, scène en infobulle, alerte si un personnage ne parle pas ; un clic ouvre le repère', async () => {
    const onOpenStep = vi.fn();
    const timeline = [{ partner: 'OPHÉLIE', steps: [
      step({ scene: -1, sceneTitle: 'Au lever du rideau', file: 'HAMLET.md', line: null }),
      step({ nature: 'rejet', note: 'Au couvent.', absent: ['OPHÉLIE'] }),
      step({ from: 'OPHÉLIE', to: 'HAMLET', nature: 'désarroi', line: 9 }),
      step({ mutual: true, nature: 'deuil' }),
    ] }];
    const wrapper = mount(CharacterPresence, { props: { summary: HAMLET, message: null, timeline, onOpenStep } });

    const steps = wrapper.findAll('.theatre-sheet-step');
    await steps[2].trigger('click');

    expect(wrapper.find('.theatre-sheet-rapport-partner').text()).toBe('OPHÉLIE');
    expect(steps.map(s => s.text())).toEqual(['→ amour', '→ rejet', '← désarroi', '↔ deuil']);
    expect(steps[1].attributes('title')).toBe('Acte I › Scène 1 — Au couvent. ⚠ OPHÉLIE ne parle pas dans cette scène');
    expect(steps[1].classes()).toContain('theatre-sheet-step-warning');
    expect(onOpenStep).toHaveBeenCalledWith('S1.md', 9);
  });

  it('liste ce qui est à vérifier pour ce personnage, les incohérences en rouge', () => {
    const issues = [
      { domain: 'kinship' as const, code: 'kin-age', severity: 'error' as const, message: 'MARTHE (30 ans) n’est pas plus âgé que son enfant HAMLET (32 ans).', characters: ['MARTHE', 'HAMLET'] },
      { domain: 'presence' as const, code: 'vanishes', severity: 'warning' as const, message: 'HAMLET ne parle plus après Acte I : un fil abandonné ?', characters: ['HAMLET'] },
    ];
    const wrapper = mount(CharacterPresence, { props: { summary: HAMLET, message: null, issues } });
    const items = wrapper.findAll('.theatre-sheet-issues .theatre-issue');
    expect(items.map(i => [i.classes().includes('theatre-issue-error'), i.find('.theatre-issue-message').text()])).toEqual([
      [true, 'MARTHE (30 ans) n’est pas plus âgé que son enfant HAMLET (32 ans).'],
      [false, 'HAMLET ne parle plus après Acte I : un fil abandonné ?'],
    ]);
    expect(mount(CharacterPresence, { props: { summary: HAMLET, message: null } }).find('.theatre-sheet-issues').exists()).toBe(false);
  });
});

