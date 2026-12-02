import { describe, expect, it } from 'vitest';
import { families } from '../../src/kinship';

const link = (from: string, kind: string, to: string) => ({ from, to, kind });

describe('families', () => {
  it('réunit les personnages reliés par la parenté et part de l’ancêtre sans parents', () => {
    const links = [
      link('PAUL', 'parents', 'MARTHE'),
      link('PAUL', 'conjoint', 'CLAIRE'),
      link('JEANNE', 'parents', 'PAUL'),
      link('ROSE', 'fratrie', 'ANSELME'),
      link('HORATIO', 'relations', 'PAUL'),
    ];
    expect(families(links, ['CLAIRE', 'PAUL', 'MARTHE', 'ROSE', 'ANSELME', 'HORATIO'])).toEqual([
      { root: 'MARTHE', members: ['CLAIRE', 'PAUL', 'MARTHE', 'JEANNE'] },
      { root: 'ROSE', members: ['ROSE', 'ANSELME'] },
    ]);
  });

  it('lit les enfants déclarés d’un côté comme de l’autre, sans casse', () => {
    expect(families([link('MARTHE', 'enfants', 'paul')], ['PAUL', 'MARTHE'])).toEqual([
      { root: 'MARTHE', members: ['PAUL', 'MARTHE'] },
    ]);
  });

  it('sans parenté, aucune famille', () => {
    expect(families([link('A', 'relations', 'B')], ['A', 'B'])).toEqual([]);
  });
});
