import { describe, expect, it } from 'vitest';
import { rankCharacters, rankNatures, rapportInputAt } from '../../src/rapport-input';

const NAMES = ['MARTHE', 'ANSELME', 'LE SPECTRE'];
const at = (before: string) => rapportInputAt(before, NAMES);

describe('rapportInputAt', () => {
  it('propose l’encadré dès « > [ », tant que la saisie peut encore devenir « rapport »', () => {
    expect(at('> [')).toEqual({ stage: 'callout', start: 2, query: '' });
    expect(at('  > [!rap')).toEqual({ stage: 'callout', start: 4, query: 'rap' });
    expect(at('> [!note')).toBeNull();
    expect(at('> [[lien')).toBeNull();
    expect(at('Texte [!rap')).toBeNull();
  });

  it('puis le premier personnage, un nom de plusieurs mots compris', () => {
    expect(at('> [!rapport] ')).toEqual({ stage: 'from', start: 13, query: '' });
    expect(at('> [!rapport] MA')).toEqual({ stage: 'from', start: 13, query: 'MA' });
    expect(at('> [!rapport] LE ')).toEqual({ stage: 'from', start: 13, query: 'LE ' });
  });

  it('puis la flèche, une fois le nom complet', () => {
    expect(at('> [!rapport] MARTHE ')).toEqual({ stage: 'arrow', start: 20, query: '', from: 'MARTHE' });
    expect(at('> [!rapport] le spectre -')).toEqual({ stage: 'arrow', start: 24, query: '-', from: 'LE SPECTRE' });
  });

  it('puis le second personnage, après n’importe quelle flèche', () => {
    expect(at('> [!rapport] MARTHE → ')).toEqual({ stage: 'to', start: 22, query: '', from: 'MARTHE' });
    expect(at('> [!rapport] MARTHE <-> AN')).toEqual({ stage: 'to', start: 24, query: 'AN', from: 'MARTHE' });
  });

  it('enfin le rapport, après les deux-points', () => {
    expect(at('> [!rapport] MARTHE → ANSELME : co')).toEqual({ stage: 'nature', start: 32, query: 'co', from: 'MARTHE', to: 'ANSELME' });
    expect(at('> [!rapport] MARTHE ANSELME : co')).toBeNull();
  });
});

describe('rankNatures', () => {
  it('les rapports de la pièce par fréquence, puis les courants, sans casse ni accents, sans la saisie exacte', () => {
    const used = new Map([['Colère', 1], ['estime', 3], ['confiance', 1]]);
    expect(rankNatures(used, 'co').map(n => [n.nature, n.uses])).toEqual([['Colère', 1], ['confiance', 1]]);
    expect(rankNatures(used, 'e').slice(0, 3).map(n => n.nature)).toEqual(['estime', 'Colère', 'confiance']);
    expect(rankNatures(new Map(), 'haine')).toEqual([]);
    expect(rankNatures(new Map(), 'méf').map(n => n.nature)).toEqual(['méfiance']);
  });
});

describe('rankCharacters', () => {
  it('ceux de la scène d’abord, puis ceux qui commencent par la saisie, sans le premier personnage', () => {
    expect(rankCharacters(['ROSE', 'ANSELME', 'MARTHE', 'CLAIRE'], ['MARTHE', 'CLAIRE'], '', 'MARTHE')).toEqual([
      { name: 'CLAIRE', inScene: true }, { name: 'ANSELME', inScene: false }, { name: 'ROSE', inScene: false },
    ]);
    expect(rankCharacters(['UN MARIN', 'MARTHE'], [], 'ma').map(c => c.name)).toEqual(['MARTHE', 'UN MARIN']);
  });
});
