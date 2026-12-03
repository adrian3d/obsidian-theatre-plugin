import { describe, expect, it } from 'vitest';
import {
  findSuspiciousNames,
  fold,
  hueFor,
  levenshtein,
  matchCharacters,
  nameKey,
  parseCast,
  rankSpeakers,
  speakerHistory,
  type CastMember,
} from '../../src/cast';
import { addToCastValue, castProposals } from '../../src/cast';

const cast = (...names: string[]): CastMember[] => names.map(name => ({ name, description: '' }));

describe('nameKey', () => {
  it('met en majuscules françaises et réduit les espaces de « ophélie  la\tjeune »', () => {
    expect(nameKey('  ophélie  la\tjeune ')).toBe('OPHÉLIE LA JEUNE');
  });
});

describe('fold', () => {
  it.each([
    ['Ophélie', 'OPHELIE'],
    ['Ève', 'EVE'],
    ['françois', 'FRANCOIS'],
    ['Cœur', 'CŒUR'],
    ['  jean   paul ', 'JEAN PAUL'],
  ])('replie « %s » en « %s »', (name, folded) => {
    expect(fold(name)).toBe(folded);
  });
});

describe('parseCast', () => {
  it('lit une liste « NOM, description »', () => {
    expect(parseCast(['HAMLET, prince de Danemark', 'OPHÉLIE'])).toEqual([
      { name: 'HAMLET', description: 'prince de Danemark' },
      { name: 'OPHÉLIE', description: '' },
    ]);
  });

  it.each([
    ['POLONIUS : chambellan', 'POLONIUS', 'chambellan'],
    ['POLONIUS — chambellan', 'POLONIUS', 'chambellan'],
    ['POLONIUS – chambellan', 'POLONIUS', 'chambellan'],
    ['POLONIUS, chambellan, père de Laërte', 'POLONIUS', 'chambellan, père de Laërte'],
    ['  HORATIO ,   ami  ', 'HORATIO', 'ami'],
    ['HORATIO,', 'HORATIO', ''],
    ['JEAN-PAUL - un ami', 'JEAN-PAUL - un ami', ''],
  ])('découpe « %s » en nom « %s » et description « %s »', (item, name, description) => {
    expect(parseCast([item])).toEqual([{ name, description }]);
  });

  it('lit des éléments objets « - HAMLET: prince » d’une liste YAML', () => {
    expect(parseCast([{ HAMLET: 'prince' }, { OPHÉLIE: null }, { HORATIO: 'ami', LAERTE: 'frère' }])).toEqual([
      { name: 'HAMLET', description: 'prince' },
      { name: 'OPHÉLIE', description: '' },
      { name: 'HORATIO', description: 'ami' },
      { name: 'LAERTE', description: 'frère' },
    ]);
  });

  it('lit une table « NOM: description » et convertit les valeurs en texte', () => {
    expect(parseCast({ HAMLET: '  prince de Danemark ', OPHÉLIE: null, GARDE: 3 })).toEqual([
      { name: 'HAMLET', description: 'prince de Danemark' },
      { name: 'OPHÉLIE', description: '' },
      { name: 'GARDE', description: '3' },
    ]);
  });

  it('lit une chaîne multiligne, une entrée par ligne', () => {
    expect(parseCast('HAMLET, prince\nOPHÉLIE\n\n')).toEqual([
      { name: 'HAMLET', description: 'prince' },
      { name: 'OPHÉLIE', description: '' },
    ]);
  });

  it('écarte les doublons sans tenir compte de la casse ni des espaces, en gardant le premier', () => {
    expect(parseCast(['HAMLET, prince', 'Hamlet, autre', ' hamlet ', 'OPHÉLIE'])).toEqual([
      { name: 'HAMLET', description: 'prince' },
      { name: 'OPHÉLIE', description: '' },
    ]);
  });

  it('écarte les entrées vides ou sans nom', () => {
    expect(parseCast(['', '   ', ', sans nom', null, 'HAMLET'])).toEqual([{ name: 'HAMLET', description: '' }]);
  });

  it('lit un nombre seul de la liste comme un nom, comme le fait la table : « - 1789 »', () => {
    expect(parseCast([1789, 'HAMLET'])).toEqual([{ name: '1789', description: '' }, { name: 'HAMLET', description: '' }]);
  });

  it.each([[null], [undefined], [42], [true]])('renvoie une distribution vide pour %s', value => {
    expect(parseCast(value)).toEqual([]);
  });
});

describe('speakerHistory', () => {
  const lines = [
    '---',
    'personnages: [HAMLET]',
    '---',
    '**HAMLET :** Un',
    'suite',
    '  **OPHÉLIE :** Deux',
    '*Il sort.*',
    '**HORATIO :** Trois',
  ];

  it('liste les interlocuteurs avant la ligne donnée, hors frontmatter', () => {
    expect(speakerHistory(lines, 7)).toEqual(['HAMLET', 'OPHÉLIE']);
  });

  it('s’arrête à la fin du texte quand la ligne dépasse', () => {
    expect(speakerHistory(lines, 100)).toEqual(['HAMLET', 'OPHÉLIE', 'HORATIO']);
  });

  it('renvoie une liste vide avant la première réplique', () => {
    expect(speakerHistory(lines, 3)).toEqual([]);
  });
});

describe('rankSpeakers', () => {
  const names = ['HAMLET', 'OPHÉLIE', 'HORATIO', 'POLONIUS'];

  it('propose l’avant-dernier interlocuteur en tête et met le dernier en fin de liste', () => {
    expect(rankSpeakers(names, ['HAMLET', 'OPHÉLIE', 'HAMLET'])).toEqual({
      names: ['OPHÉLIE', 'HORATIO', 'POLONIUS', 'HAMLET'],
      predicted: 'OPHÉLIE',
    });
  });

  it('classe les interlocuteurs récents du plus récent au plus ancien avant les autres', () => {
    expect(rankSpeakers(names, ['POLONIUS', 'HORATIO', 'OPHÉLIE', 'HAMLET'])).toEqual({
      names: ['OPHÉLIE', 'HORATIO', 'POLONIUS', 'HAMLET'],
      predicted: 'OPHÉLIE',
    });
  });

  it('trie alphabétiquement en français sans historique et ne prédit personne', () => {
    expect(rankSpeakers(['ZOÉ', 'ÉLISE', 'ADAM'], [])).toEqual({ names: ['ADAM', 'ÉLISE', 'ZOÉ'], predicted: null });
  });

  it('ne prédit personne avec un seul interlocuteur, placé en fin de liste', () => {
    expect(rankSpeakers(names, ['HORATIO', 'HORATIO'])).toEqual({
      names: ['HAMLET', 'OPHÉLIE', 'POLONIUS', 'HORATIO'],
      predicted: null,
    });
  });

  it('rapproche l’historique des noms sans tenir compte de la casse et ignore les inconnus', () => {
    expect(rankSpeakers(['HAMLET', 'OPHÉLIE'], ['ophélie', 'LE SPECTRE', 'hamlet'])).toEqual({
      names: ['OPHÉLIE', 'HAMLET'],
      predicted: 'OPHÉLIE',
    });
  });
});

describe('matchCharacters', () => {
  const names = ['LE ROI', 'ROSALINDE', 'HÉRODE', 'PIERROT', 'HAMLET'];

  it('classe le début du nom, puis le début d’un mot, puis le contenu', () => {
    expect(matchCharacters(names, 'ro')).toEqual(['ROSALINDE', 'LE ROI', 'HÉRODE', 'PIERROT']);
  });

  it('ignore accents et casse de la recherche', () => {
    expect(matchCharacters(names, 'héro')).toEqual(['HÉRODE']);
    expect(matchCharacters(names, 'hero')).toEqual(['HÉRODE']);
  });

  it('reconnaît le début d’un mot après un trait d’union', () => {
    expect(matchCharacters(['JEAN-PAUL', 'PAULINE'], 'paul')).toEqual(['PAULINE', 'JEAN-PAUL']);
  });

  it('reconnaît le début d’un mot après une apostrophe droite ou typographique', () => {
    expect(matchCharacters(['BARTHOLO', 'D\'ARTAGNAN', 'L’ARLÉSIENNE'], 'ar')).toEqual([
      'D\'ARTAGNAN',
      'L’ARLÉSIENNE',
      'BARTHOLO',
    ]);
  });

  it('garde l’ordre d’origine à rang égal', () => {
    expect(matchCharacters(['HORATIO', 'HAMLET', 'HÉCUBE'], 'h')).toEqual(['HORATIO', 'HAMLET', 'HÉCUBE']);
  });

  it('renvoie la liste telle quelle pour une recherche vide ou blanche', () => {
    expect(matchCharacters(names, '')).toBe(names);
    expect(matchCharacters(names, '   ')).toBe(names);
  });

  it('renvoie une liste vide sans correspondance', () => {
    expect(matchCharacters(names, 'xyz')).toEqual([]);
  });
});

describe('levenshtein', () => {
  it.each([
    ['', '', 0],
    ['HAMLET', 'HAMLET', 0],
    ['ABC', '', 3],
    ['', 'AB', 2],
    ['CHAT', 'CHATS', 1],
    ['HAMLT', 'HAMLET', 1],
    ['KITTEN', 'SITTING', 3],
    ['POLONIUS', 'POLONUIS', 2],
  ])('mesure %s → %s à %i', (a, b, d) => {
    expect(levenshtein(a, b)).toBe(d);
  });
});

describe('findSuspiciousNames', () => {
  it('ne signale pas un nom déclaré à l’identique', () => {
    expect(findSuspiciousNames(new Map([['HAMLET', 5]]), cast('HAMLET'))).toEqual(new Map());
  });

  it('signale une variante de casse d’un nom déclaré', () => {
    expect(findSuspiciousNames(new Map([['Hamlet', 1]]), cast('HAMLET'))).toEqual(
      new Map([['Hamlet', { kind: 'typo', suggestion: 'HAMLET' }]]),
    );
  });

  it('signale une variante d’accent d’un nom déclaré', () => {
    expect(findSuspiciousNames(new Map([['OPHELIE', 4]]), cast('OPHÉLIE'))).toEqual(
      new Map([['OPHELIE', { kind: 'typo', suggestion: 'OPHÉLIE' }]]),
    );
  });

  it('signale un nom à une lettre près d’un nom déclaré court', () => {
    expect(findSuspiciousNames(new Map([['HAMLT', 7]]), cast('HAMLET'))).toEqual(
      new Map([['HAMLT', { kind: 'typo', suggestion: 'HAMLET' }]]),
    );
  });

  it('tolère deux lettres d’écart pour des noms d’au moins six lettres', () => {
    expect(findSuspiciousNames(new Map([['POLONUIS', 1]]), cast('POLONIUS'))).toEqual(
      new Map([['POLONUIS', { kind: 'typo', suggestion: 'POLONIUS' }]]),
    );
  });

  it('classe hors distribution un nom à deux lettres d’un nom déclaré court', () => {
    expect(findSuspiciousNames(new Map([['HAMXT', 1]]), cast('HAMLET'))).toEqual(
      new Map([['HAMXT', { kind: 'not-in-cast' }]]),
    );
  });

  it('classe hors distribution un nom sans ressemblance', () => {
    expect(findSuspiciousNames(new Map([['LAERTE', 3], ['HAMLET', 2]]), cast('HAMLET'))).toEqual(
      new Map([['LAERTE', { kind: 'not-in-cast' }]]),
    );
  });

  it('sans distribution, signale un nom rare proche d’un nom plus fréquent', () => {
    expect(findSuspiciousNames(new Map([['HAMLET', 10], ['HAMLT', 2]]), [])).toEqual(
      new Map([['HAMLT', { kind: 'typo', suggestion: 'HAMLET' }]]),
    );
  });

  it('sans distribution, ne signale pas un nom proche employé plus de deux fois', () => {
    expect(findSuspiciousNames(new Map([['HAMLET', 10], ['HAMLT', 3]]), [])).toEqual(new Map());
  });

  it('sans distribution, signale la variante de casse la moins fréquente, quelle que soit sa fréquence', () => {
    expect(findSuspiciousNames(new Map([['HAMLET', 5], ['Hamlet', 7]]), [])).toEqual(
      new Map([['HAMLET', { kind: 'typo', suggestion: 'Hamlet' }]]),
    );
  });

  it('sans distribution, ne signale aucune de deux variantes de casse aussi fréquentes', () => {
    expect(findSuspiciousNames(new Map([['HAMLET', 2], ['Hamlet', 2]]), [])).toEqual(new Map());
  });

  it('à distance égale, suggère le nom le plus fréquent', () => {
    const counts = new Map([['HAMLET', 5], ['HAMLOT', 9], ['HAMLAT', 1]]);

    expect(findSuspiciousNames(counts, [])).toEqual(new Map([['HAMLAT', { kind: 'typo', suggestion: 'HAMLOT' }]]));
  });

  it('préfère la distance la plus courte au nom le plus fréquent', () => {
    const counts = new Map([['HORATIO', 3], ['HORAIO', 20], ['HORATI', 1]]);

    expect(findSuspiciousNames(counts, [])).toEqual(new Map([['HORATI', { kind: 'typo', suggestion: 'HORATIO' }]]));
  });

  it('renvoie une table vide sans aucun nom', () => {
    expect(findSuspiciousNames(new Map(), cast('HAMLET'))).toEqual(new Map());
  });
});

describe('hueFor', () => {
  it('renvoie 0 pour un nom vide', () => {
    expect(hueFor('')).toBe(0);
  });

  it('donne la même teinte aux variantes de casse et d’espaces', () => {
    expect(hueFor('  hamlet ')).toBe(hueFor('HAMLET'));
    expect(hueFor('le  roi')).toBe(hueFor('LE ROI'));
  });

  it('donne des teintes fixes et distinctes à HAMLET et OPHÉLIE', () => {
    expect(hueFor('HAMLET')).toBe(231);
    expect(hueFor('OPHÉLIE')).toBe(22);
  });

  it('reste dans l’intervalle [0, 360[', () => {
    for (const name of ['A', 'HAMLET', 'LE SPECTRE DU ROI', 'Ophélie', 'X'.repeat(50)]) {
      const h = hueFor(name);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(360);
    }
  });
});

describe('addToCastValue', () => {
  it('ajoute le personnage dans la forme de la distribution', () => {
    expect(addToCastValue(['HAMLET, prince'], 'OPHÉLIE')).toEqual(['HAMLET, prince', 'OPHÉLIE']);
    expect(addToCastValue({ HAMLET: 'prince' }, 'OPHÉLIE')).toEqual({ HAMLET: 'prince', OPHÉLIE: null });
    expect(addToCastValue('HAMLET\n', 'OPHÉLIE')).toBe('HAMLET\nOPHÉLIE');
    expect(addToCastValue(undefined, 'OPHÉLIE')).toEqual(['OPHÉLIE']);
    expect(addToCastValue('', 'OPHÉLIE')).toEqual(['OPHÉLIE']);
  });

  it('ne double pas un personnage déjà là, à la casse près', () => {
    const cast = ['HAMLET, prince'];
    expect(addToCastValue(cast, 'Hamlet')).toBe(cast);
  });
});

describe('castProposals', () => {
  it('propose ceux qui parlent sans être dans la distribution, pas les fautes de frappe', () => {
    const text = '**HAMLET :** a\n\n**HAMLTE :** b\n\n**ROSE :** c\n\n> **YORICK :** non';
    expect(castProposals(text, [{ name: 'HAMLET', description: '' }])).toEqual(['ROSE']);
  });

  it('rien sans distribution déclarée', () => {
    expect(castProposals('**ROSE :** c', [])).toEqual([]);
  });
});
