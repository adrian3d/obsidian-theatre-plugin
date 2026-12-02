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
      markers: 0,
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
      markers: 0,
    });
  });

  it('ne renomme pas une étiquette dont la casse diffère', () => {
    expect(renameInContent('**Hamlet :** Oui', 'HAMLET', 'LE PRINCE', true)).toEqual({
      content: '**Hamlet :** Oui',
      labels: 0,
      mentions: 0,
      markers: 0,
    });
  });

  it('traite les caractères spéciaux du nom littéralement', () => {
    expect(renameInContent('**M. X :** Bonjour MAX et M. X.', 'M. X', 'MONSIEUR X', true)).toEqual({
      content: '**MONSIEUR X :** Bonjour MAX et MONSIEUR X.',
      labels: 1,
      mentions: 1,
      markers: 0,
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
      markers: 0,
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

  it('fusionne dans le nouveau nom déjà listé en lui reportant la description de l’ancien', () => {
    expect(renameInCastValue(['HAMLET, prince', 'LE PRINCE'], 'HAMLET', 'LE PRINCE')).toEqual(['LE PRINCE, prince']);
    expect(renameInCastValue([{ HAMLET: 'prince' }, { 'LE PRINCE': null }], 'HAMLET', 'LE PRINCE')).toEqual([{ 'LE PRINCE': 'prince' }]);
  });

  it('fusionne sans toucher à la description du nouveau nom quand il en a une', () => {
    expect(renameInCastValue(['HAMLET, prince', 'LE PRINCE, héritier'], 'HAMLET', 'LE PRINCE')).toEqual(['LE PRINCE, héritier']);
  });

  it('corrige la casse d’un nom de la liste, à sa place : « Hamlet » → « HAMLET »', () => {
    expect(renameInCastValue(['Hamlet, prince', 'OPHÉLIE'], 'Hamlet', 'HAMLET')).toEqual(['HAMLET, prince', 'OPHÉLIE']);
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

  it('reporte la description de l’ancien nom quel que soit l’ordre des clés de la table', () => {
    expect(renameInCastValue({ HAMLET: 'prince', 'LE PRINCE': null }, 'HAMLET', 'LE PRINCE'))
      .toEqual({ 'LE PRINCE': 'prince' });
  });

  it('corrige la casse d’une clé de la table, à sa place', () => {
    const out = renameInCastValue({ Hamlet: 'prince', OPHÉLIE: null }, 'Hamlet', 'HAMLET');
    expect(out).toEqual({ HAMLET: 'prince', OPHÉLIE: null });
    expect(Object.keys(out as object)).toEqual(['HAMLET', 'OPHÉLIE']);
  });

  it('renomme une distribution écrite en bloc de texte, ligne par ligne', () => {
    expect(renameInCastValue('HAMLET, prince\nOPHÉLIE', 'HAMLET', 'LE PRINCE')).toBe('LE PRINCE, prince\nOPHÉLIE');
  });

  it.each([[null], [undefined], [42]])('renvoie tel quel %s', value => {
    expect(renameInCastValue(value, 'HAMLET', 'LE PRINCE')).toBe(value);
  });
});

describe('renameInContent : repères de relation', () => {
  it('renomme toujours les noms d’un repère [!relation], même sans « aussi dans le texte »', () => {
    const text = '**HAMLET :** Va.\n> [!relation] HAMLET → OPHÉLIE : rejet\n> HAMLET la repousse.';

    const result = renameInContent(text, 'HAMLET', 'LE PRINCE', false);

    expect(result.content).toBe('**LE PRINCE :** Va.\n> [!relation] LE PRINCE → OPHÉLIE : rejet\n> HAMLET la repousse.');
    expect([result.labels, result.mentions, result.markers]).toEqual([1, 0, 1]);
  });

  it('renomme les deux côtés d’un repère, et seulement le mot entier', () => {
    const result = renameInContent('> [!relation] OPHÉLIE ↔ HAMLET : amour\n> [!relation] HAMLETTE → HAMLET : jalousie', 'HAMLET', 'LE PRINCE', false);
    expect(result.content).toBe('> [!relation] OPHÉLIE ↔ LE PRINCE : amour\n> [!relation] HAMLETTE → LE PRINCE : jalousie');
    expect(result.markers).toBe(2);
  });
});
