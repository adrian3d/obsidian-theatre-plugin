import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { loadCharacterPresence, summarizeCharacter } from '../../src/character-presence';
import type { PresenceData } from '../../src/presence-query';

const DATA: PresenceData = {
  title: 'Hamlet',
  scenes: [
    { short: '1', title: 'Acte I › Scène 1', replies: 3 },
    { short: '2', title: 'Acte I › Scène 2', replies: 2 },
    { short: '1', title: 'Acte II › Scène 1', replies: 4 },
  ],
  acts: [],
  rows: [
    { name: 'HAMLET', hue: null, group: null, replies: [2, 0, 3], words: [20, 0, 130], total: 5 },
    { name: 'OPHÉLIE', hue: null, group: null, replies: [1, 2, 0], words: [5, 10, 0], total: 3 },
    { name: 'HORATIO', hue: null, group: null, replies: [0, 0, 1], words: [0, 0, 4], total: 1 },
    { name: 'SPECTRE', hue: null, group: null, replies: [0, 0, 0], words: [0, 0, 0], total: 0 },
  ],
  maxWords: 130,
};

describe('summarizeCharacter', () => {
  it('compte répliques, mots, durée et scènes, sans tenir compte de la casse du nom', () => {
    const s = summarizeCharacter(DATA, 'hamlet', 130);

    expect(s).toMatchObject({ name: 'HAMLET', replies: 5, words: 150, duration: '1 min', present: 2, sceneCount: 3 });
    expect(s.scenes).toEqual([
      { index: 0, title: 'Acte I › Scène 1', replies: 2, words: 20 },
      { index: 2, title: 'Acte II › Scène 1', replies: 3, words: 130 },
    ]);
    expect([s.first, s.last]).toEqual(['Acte I › Scène 1', 'Acte II › Scène 1']);
  });

  it('classe les partenaires par scènes partagées, puis par ordre de la distribution', () => {
    expect(summarizeCharacter({ ...DATA, rows: [...DATA.rows, { name: 'LAERTE', hue: null, group: null, replies: [1, 0, 2], words: [1, 0, 2], total: 3 }] }, 'HAMLET', 130).partners).toEqual([
      { name: 'LAERTE', scenes: 2 },
      { name: 'OPHÉLIE', scenes: 1 },
      { name: 'HORATIO', scenes: 1 },
    ]);
    expect(summarizeCharacter(DATA, 'OPHÉLIE', 130).partners).toEqual([{ name: 'HAMLET', scenes: 1 }]);
  });

  it('un rôle muet : aucune scène, aucun partenaire, le message le dit', () => {
    const s = summarizeCharacter(DATA, 'SPECTRE', 130);
    expect(s.message).toBe('SPECTRE ne parle dans aucune scène de la pièce.');
    expect([s.present, s.scenes, s.partners]).toEqual([0, [], []]);
  });

  it('un nom absent de la pièce : le message le dit aussi', () => {
    expect(summarizeCharacter(DATA, 'LAERTE', 130).message).toBe('LAERTE ne parle dans aucune scène de la pièce.');
  });
});

describe('loadCharacterPresence', () => {
  it('depuis la fiche, retrouve la pièce et le personnage par la propriété « personnage », sinon par le nom du fichier', async () => {
    const app = FakeApp.with({
      'H/index.md': '---\npersonnages:\n  - HAMLET\n---\n# Hamlet\n',
      'H/Acte I/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.\n\n**OPHÉLIE :** Mon seigneur.',
      'H/Personnages/Le prince.md': '---\npersonnage: HAMLET\n---\n# Le prince\n',
      'H/Personnages/OPHÉLIE.md': '# OPHÉLIE\n',
    });

    const prince = await loadCharacterPresence(app as never, app.file('H/Personnages/Le prince.md') as never, '', 130);
    const ophelie = await loadCharacterPresence(app as never, app.file('H/Personnages/OPHÉLIE.md') as never, '', 130);
    const named = await loadCharacterPresence(app as never, app.file('H/Personnages/OPHÉLIE.md') as never, 'HAMLET', 130);

    expect([prince.summary?.name, prince.summary?.replies]).toEqual(['HAMLET', 1]);
    expect(prince.scenes.map(s => s.file.path)).toEqual(['H/Acte I/Scène 1.md']);
    expect(ophelie.summary?.name).toBe('OPHÉLIE');
    expect(named.summary?.name).toBe('HAMLET');
  });

  it('une fiche rangée hors d’une pièce : le dit', async () => {
    const app = FakeApp.with({ 'Notes/Personne.md': '# Personne\n' });
    const result = await loadCharacterPresence(app as never, app.file('Notes/Personne.md') as never, '', 130);
    expect(result.summary).toBeNull();
    expect(result.message).toBe('Cette fiche n’est rangée avec aucune pièce.');
  });
});

describe('loadCharacterPresence : relations', () => {
  it('ajoute ses liens et la frise de ses rapports, avec les repères qui citent un personnage muet dans la scène', async () => {
    const app = FakeApp.with({
      'H/index.md': '# Hamlet\n',
      'H/Acte I/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.\n\n> [!relation] HAMLET → OPHÉLIE : rejet',
      'H/Acte I/Scène 2.md': '### Scène 2\n\n**OPHÉLIE :** Non.\n\n> [!relation] OPHÉLIE → HAMLET : désarroi',
      'H/Personnages/HAMLET.md': '---\npersonnage: HAMLET\nparents: "[[GERTRUDE]]"\n---\n# HAMLET\n\n## Relations\n\n- [[OPHÉLIE]] (amour)\n',
    });

    const result = await loadCharacterPresence(app as never, app.file('H/Personnages/HAMLET.md') as never, '', 130);

    expect(result.links).toEqual([{ kind: 'parents', label: 'Parents', names: ['GERTRUDE'] }]);
    expect(result.timeline.map(t => [t.partner, t.steps.map(s => [s.nature, s.sceneTitle, s.from, s.absent])])).toEqual([
      ['OPHÉLIE', [
        ['amour', 'Au lever du rideau', 'HAMLET', []],
        ['rejet', 'Acte I › Scène 1', 'HAMLET', ['OPHÉLIE']],
        ['désarroi', 'Acte I › Scène 2', 'OPHÉLIE', ['HAMLET']],
      ]],
    ]);
  });
});
