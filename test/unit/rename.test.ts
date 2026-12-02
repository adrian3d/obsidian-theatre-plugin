import { describe, expect, it } from 'vitest';
import { renameInCastValue, renameInContent } from '../../src/rename';

describe('renameInContent', () => {
  const content = [
    '---',
    'personnages:',
    '  - HAMLET, prince',
    '---',
    '### Scène 1 - HAMLET seul',
    '**HAMLET :** Je suis HAMLET, fils d’HAMLET.',
    '  **HAMLET:** Hamlet ou HAMLETTE ou HAMLET2 ?',
    '**OPHÉLIE :** Adieu HAMLET.',
    '**LE SPECTRE DE HAMLET :** Venge-moi.',
  ].join('\n');

  it('renomme seulement les étiquettes de réplique sans toucher au texte', () => {
    expect(renameInContent(content, 'HAMLET', 'LE PRINCE', false)).toEqual({
      content: [
        '---',
        'personnages:',
        '  - HAMLET, prince',
        '---',
        '### Scène 1 - HAMLET seul',
        '**LE PRINCE :** Je suis HAMLET, fils d’HAMLET.',
        '  **LE PRINCE:** Hamlet ou HAMLETTE ou HAMLET2 ?',
        '**OPHÉLIE :** Adieu HAMLET.',
        '**LE SPECTRE DE HAMLET :** Venge-moi.',
      ].join('\n'),
      labels: 2,
      mentions: 0,
    });
  });

  it('renomme aussi les mentions en mot entier et à la casse exacte, hors frontmatter et étiquettes des autres', () => {
    expect(renameInContent(content, 'HAMLET', 'LE PRINCE', true)).toEqual({
      content: [
        '---',
        'personnages:',
        '  - HAMLET, prince',
        '---',
        '### Scène 1 - LE PRINCE seul',
        '**LE PRINCE :** Je suis LE PRINCE, fils d’LE PRINCE.',
        '  **LE PRINCE:** Hamlet ou HAMLETTE ou HAMLET2 ?',
        '**OPHÉLIE :** Adieu LE PRINCE.',
        '**LE SPECTRE DE HAMLET :** Venge-moi.',
      ].join('\n'),
      labels: 2,
      mentions: 4,
    });
  });

  it('ne renomme pas une étiquette dont la casse diffère', () => {
    expect(renameInContent('**Hamlet :** Oui', 'HAMLET', 'LE PRINCE', true)).toEqual({
      content: '**Hamlet :** Oui',
      labels: 0,
      mentions: 0,
    });
  });

  it('traite les caractères spéciaux du nom littéralement', () => {
    expect(renameInContent('**M. X :** Bonjour MAX et M. X.', 'M. X', 'MONSIEUR X', true)).toEqual({
      content: '**MONSIEUR X :** Bonjour MAX et MONSIEUR X.',
      labels: 1,
      mentions: 1,
    });
  });

  it('écrit le nouveau nom tel quel, même s’il contient « $ »', () => {
    expect(renameInContent('**A :** A', 'A', '$1&', true).content).toBe('**$1& :** $1&');
  });

  it('renvoie le texte inchangé et des compteurs à zéro sans occurrence', () => {
    expect(renameInContent('Texte sans nom.', 'HAMLET', 'X', true)).toEqual({
      content: 'Texte sans nom.',
      labels: 0,
      mentions: 0,
    });
  });
});

describe('renameInCastValue', () => {
  it('renomme un élément « NOM, description » d’une liste en gardant la description', () => {
    expect(renameInCastValue(['HAMLET, prince', 'OPHÉLIE'], 'HAMLET', 'LE PRINCE')).toEqual(['LE PRINCE, prince', 'OPHÉLIE']);
  });

  it.each([
    ['HAMLET : prince', 'LE PRINCE : prince'],
    ['HAMLET — prince', 'LE PRINCE — prince'],
    ['HAMLET', 'LE PRINCE'],
  ])('renomme « %s » en « %s »', (item, expected) => {
    expect(renameInCastValue([item], 'HAMLET', 'LE PRINCE')).toEqual([expected]);
  });

  it('retrouve le nom sans tenir compte de la casse', () => {
    expect(renameInCastValue(['Hamlet, prince'], 'HAMLET', 'LE PRINCE')).toEqual(['LE PRINCE, prince']);
  });

  it('retire l’ancien nom d’une liste où le nouveau existe déjà', () => {
    // NOTE: comportement actuel discutable : la description de l’ancien nom est perdue, alors que la forme table la reporte.
    expect(renameInCastValue(['HAMLET, prince', 'LE PRINCE'], 'HAMLET', 'LE PRINCE')).toEqual(['LE PRINCE']);
  });

  it('supprime le personnage d’une liste lors d’un renommage qui ne change que la casse', () => {
    // NOTE: comportement actuel discutable : « Hamlet » → « HAMLET » vide la distribution au lieu de corriger la casse.
    expect(renameInCastValue(['Hamlet, prince', 'OPHÉLIE'], 'Hamlet', 'HAMLET')).toEqual(['OPHÉLIE']);
  });

  it('renomme un élément objet d’une liste et laisse les objets à plusieurs clés', () => {
    expect(renameInCastValue(
      [{ HAMLET: 'prince' }, { OPHÉLIE: null }, { HAMLET: 'a', HORATIO: 'b' }, 42],
      'HAMLET',
      'LE PRINCE',
    )).toEqual([{ 'LE PRINCE': 'prince' }, { OPHÉLIE: null }, { HAMLET: 'a', HORATIO: 'b' }, 42]);
  });

  it('renomme une clé de table à la même place', () => {
    const out = renameInCastValue({ OPHÉLIE: 'fille', HAMLET: 'prince', HORATIO: 'ami' }, 'hamlet', 'LE PRINCE');

    expect(out).toEqual({ OPHÉLIE: 'fille', 'LE PRINCE': 'prince', HORATIO: 'ami' });
    expect(Object.keys(out as object)).toEqual(['OPHÉLIE', 'LE PRINCE', 'HORATIO']);
  });

  it('garde la description du nouveau nom déjà présent dans la table', () => {
    expect(renameInCastValue({ HAMLET: 'prince', 'LE PRINCE': 'héritier' }, 'HAMLET', 'LE PRINCE'))
      .toEqual({ 'LE PRINCE': 'héritier' });
  });

  it('reporte la description de l’ancien nom sur le nouveau sans description quand celui-ci le précède', () => {
    expect(renameInCastValue({ 'LE PRINCE': null, HAMLET: 'prince' }, 'HAMLET', 'LE PRINCE'))
      .toEqual({ 'LE PRINCE': 'prince' });
  });

  it('perd la description de l’ancien nom quand le nouveau, sans description, le suit dans la table', () => {
    // NOTE: comportement actuel discutable : le report dépend de l’ordre des clés ; ici « prince » est écrasé par null.
    expect(renameInCastValue({ HAMLET: 'prince', 'LE PRINCE': null }, 'HAMLET', 'LE PRINCE'))
      .toEqual({ 'LE PRINCE': null });
  });

  it('supprime le personnage d’une table lors d’un renommage qui ne change que la casse', () => {
    // NOTE: comportement actuel discutable : « Hamlet » → « HAMLET » retire l’entrée de la table.
    expect(renameInCastValue({ Hamlet: 'prince', OPHÉLIE: null }, 'Hamlet', 'HAMLET')).toEqual({ OPHÉLIE: null });
  });

  it.each([
    ['HAMLET, prince\nOPHÉLIE'],
    [null],
    [undefined],
    [42],
  ])('renvoie tel quel %s', value => {
    // NOTE: comportement actuel discutable : une distribution en chaîne multiligne, acceptée par parseCast, n’est pas renommée.
    expect(renameInCastValue(value, 'HAMLET', 'LE PRINCE')).toBe(value);
  });
});
