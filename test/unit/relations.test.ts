import { describe, expect, it } from 'vitest';
import {
  LINK_KINDS, characterLinks, findRelationMarkers, initialRapports, linkTargets, rapportAt, relationMarker, timelineOf,
  type RelationStep,
} from '../../src/relations';

describe('findRelationMarkers', () => {
  it('lit un repère : qui, vers qui, quel rapport, et la phrase qui suit', () => {
    const text = '**HAMLET :** Va.\n> [!relation] HAMLET → OPHÉLIE : rejet\n> Il la repousse,\n> pour la protéger.\n\nSuite.';

    expect(findRelationMarkers(text)).toEqual([
      { line: 1, from: 'HAMLET', to: 'OPHÉLIE', mutual: false, nature: 'rejet', note: 'Il la repousse, pour la protéger.' },
    ]);
  });

  it('comprend ↔ et <-> pour un rapport mutuel, ->, et ← qui inverse le sens', () => {
    const text = [
      '> [!relation] HAMLET ↔ HORATIO : amitié',
      '> [!relation] HAMLET <-> LAERTE : rivalité',
      '> [!relation] POLONIUS -> HAMLET : méfiance',
      '> [!relation] HAMLET ← CLAUDIUS : haine',
      '> [!RELATION]- LE SPECTRE → HAMLET : commandement',
    ].join('\n');

    expect(findRelationMarkers(text).map(m => [m.from, m.to, m.mutual, m.nature])).toEqual([
      ['HAMLET', 'HORATIO', true, 'amitié'],
      ['HAMLET', 'LAERTE', true, 'rivalité'],
      ['POLONIUS', 'HAMLET', false, 'méfiance'],
      ['CLAUDIUS', 'HAMLET', false, 'haine'],
      ['LE SPECTRE', 'HAMLET', false, 'commandement'],
    ]);
  });

  it('ignore un encadré mal formé et les autres encadrés', () => {
    expect(findRelationMarkers('> [!relation] HAMLET aime OPHÉLIE\n> [!note] HAMLET → OPHÉLIE : x')).toEqual([]);
  });

  it('écrit un repère dans le format qu’il sait relire', () => {
    const marker = relationMarker({ from: 'HAMLET', to: 'OPHÉLIE', mutual: false, nature: 'rejet', note: 'Il la repousse.' });
    expect(marker).toBe('> [!relation] HAMLET → OPHÉLIE : rejet\n> Il la repousse.');
    expect(findRelationMarkers(marker)[0]).toMatchObject({ from: 'HAMLET', to: 'OPHÉLIE', nature: 'rejet', note: 'Il la repousse.' });
    expect(relationMarker({ from: 'A', to: 'B', mutual: true, nature: 'amitié', note: '' })).toBe('> [!relation] A ↔ B : amitié');
  });
});

describe('liens de la fiche', () => {
  it('connaît les liens fixes et leur réciproque', () => {
    expect(Object.fromEntries(Object.entries(LINK_KINDS).map(([k, v]) => [k, v.inverse]))).toEqual({
      parents: 'enfants', enfants: 'parents', conjoint: 'conjoint', fratrie: 'fratrie', relations: 'relations',
    });
  });

  it('lit les cibles d’une propriété : liens, alias, texte, valeur seule ou liste', () => {
    expect(linkTargets(['[[GERTRUDE]]', '[[LE ROI|Claudius]]', 'HORATIO', '', 42])).toEqual(['GERTRUDE', 'LE ROI', 'HORATIO']);
    expect(linkTargets('[[OPHÉLIE]]')).toEqual(['OPHÉLIE']);
    expect(linkTargets(null)).toEqual([]);
  });

  it('lit les rapports au lever du rideau dans la rubrique « Relations » de la fiche', () => {
    const sheet = '# HAMLET\n\n## Relations\n\n- [[OPHÉLIE]] (amour) : il l’aime.\n- [[GERTRUDE]] (reproche)\n- Une note libre.\n\n## Autre\n\n- [[X]] (y)';
    expect(initialRapports(sheet, 'HAMLET')).toEqual([
      { from: 'HAMLET', to: 'OPHÉLIE', mutual: false, nature: 'amour', note: 'il l’aime.' },
      { from: 'HAMLET', to: 'GERTRUDE', mutual: false, nature: 'reproche', note: '' },
    ]);
  });
});

const step = (scene: number, from: string, to: string, nature: string, mutual = false): RelationStep =>
  ({ scene, sceneTitle: scene < 0 ? 'Au lever du rideau' : `Scène ${scene + 1}`, from, to, mutual, nature, note: '', file: '', line: null });

describe('chronologie', () => {
  const steps = [
    step(-1, 'HAMLET', 'OPHÉLIE', 'amour'),
    step(0, 'HAMLET', 'HORATIO', 'amitié', true),
    step(2, 'HAMLET', 'OPHÉLIE', 'rejet'),
    step(3, 'OPHÉLIE', 'HAMLET', 'désarroi'),
  ];

  it('donne le rapport en vigueur à une scène, dans un sens, ou mutuel', () => {
    expect(rapportAt(steps, 'HAMLET', 'OPHÉLIE', 1)?.nature).toBe('amour');
    expect(rapportAt(steps, 'hamlet', 'ophélie', 2)?.nature).toBe('rejet');
    expect(rapportAt(steps, 'OPHÉLIE', 'HAMLET', 2)).toBeNull();
    expect(rapportAt(steps, 'OPHÉLIE', 'HAMLET', 3)?.nature).toBe('désarroi');
    expect(rapportAt(steps, 'HORATIO', 'HAMLET', 5)?.nature).toBe('amitié');
  });

  it('regroupe la frise d’un personnage par partenaire, dans l’ordre de la pièce', () => {
    expect(timelineOf(steps, 'HAMLET').map(t => [t.partner, t.steps.map(s => s.nature)])).toEqual([
      ['OPHÉLIE', ['amour', 'rejet', 'désarroi']],
      ['HORATIO', ['amitié']],
    ]);
  });
});


describe('characterLinks', () => {
  it('réunit les liens déclarés dans sa fiche et ceux des autres fiches qui le visent, sans doublon', () => {
    const links = [
      { from: 'HAMLET', to: 'GERTRUDE', kind: 'parents' },
      { from: 'GERTRUDE', to: 'HAMLET', kind: 'enfants' },
      { from: 'CLAUDIUS', to: 'HAMLET', kind: 'enfants' },
      { from: 'OPHÉLIE', to: 'HAMLET', kind: 'relations' },
      { from: 'LAERTE', to: 'OPHÉLIE', kind: 'fratrie' },
    ];
    expect(characterLinks(links, 'hamlet')).toEqual([
      { kind: 'parents', label: 'Parents', names: ['GERTRUDE', 'CLAUDIUS'] },
      { kind: 'relations', label: 'Relations', names: ['OPHÉLIE'] },
    ]);
  });
});
