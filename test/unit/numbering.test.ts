import { describe, expect, it } from 'vitest';
import {
  applyLineEdits,
  nextSceneHeading,
  renumberHeadings,
  sceneNumberOf,
  setFirstSceneNumber,
  toRoman,
  usesContinuousNumbering,
  withSceneNumber,
} from '../../src/numbering';

describe('toRoman', () => {
  it.each([
    [1, 'I'],
    [4, 'IV'],
    [9, 'IX'],
    [14, 'XIV'],
    [40, 'XL'],
    [90, 'XC'],
    [400, 'CD'],
    [1994, 'MCMXCIV'],
    [3999, 'MMMCMXCIX'],
    [4000, 'MMMM'],
    [0, '0'],
    [-3, '-3'],
  ])('écrit %i en « %s »', (n, roman) => {
    expect(toRoman(n)).toBe(roman);
  });
});

describe('sceneNumberOf', () => {
  it.each([
    ['Scène 3 - Le bal', 3],
    ['Scene 4', 4],
    ['scène 12', 12],
    ['SCÈNE 2', 2],
    ['Scène IV - Le duel', 4],
    ['Scène iv', 4],
    ['Scène 2b - Intermède', 2],
    ['Scène 2 bis', 2],
    ['Scène 2 ter - Suite', 2],
    ['Scène 3x', 3],
    ['  Scène 5  ', 5],
    ['Scène 0', 0],
  ])('lit le numéro de « %s » : %i', (name, n) => {
    expect(sceneNumberOf(name)).toBe(n);
  });

  it.each([
    'Le bal',
    'Scène',
    'Scène unique',
    'Scènes 2',
    'Scène 3bc',
    'Scène IIII',
    'Prologue - Scène 1',
  ])('ne trouve pas de numéro dans « %s »', name => {
    expect(sceneNumberOf(name)).toBeNull();
  });

  it('lit « Scène dix » comme le nombre romain DIX', () => {
    // NOTE: comportement actuel discutable : un mot fait de lettres romaines (« dix », « mi ») est lu comme un numéro.
    expect(sceneNumberOf('Scène dix')).toBe(509);
  });
});

describe('withSceneNumber', () => {
  it.each([
    ['Scène 3 - Le bal', 5, 'Scène 5 - Le bal'],
    ['Scène IV - Le duel', 2, 'Scène II - Le duel'],
    ['scène iv', 7, 'scène vii'],
    ['SCENE 1', 10, 'SCENE 10'],
    ['Scène 2b - Intermède', 3, 'Scène 3 - Intermède'],
    ['Scène 2 bis', 3, 'Scène 3'],
    ['Scène 4 (nouveau) - Le bal', 5, 'Scène 5 - Le bal'],
    ['Scène  3', 4, 'Scène  4'],
    ['  Scène 3 - Fin  ', 4, 'Scène 4 - Fin'],
  ])('renumérote « %s » en %i : « %s »', (name, n, expected) => {
    expect(withSceneNumber(name, n)).toBe(expected);
  });

  it('renvoie null pour un titre sans numéro', () => {
    expect(withSceneNumber('Prologue', 1)).toBeNull();
  });
});

describe('setFirstSceneNumber', () => {
  it('renumérote le premier titre de scène après le frontmatter', () => {
    const content = '---\ntitre: x\n---\n# Hamlet\n### Scène 1 - Le bal\nTexte\n### Scène 2 - Fin';

    expect(setFirstSceneNumber(content, 4)).toBe('---\ntitre: x\n---\n# Hamlet\n### Scène 4 - Le bal\nTexte\n### Scène 2 - Fin');
  });

  it('retire les espaces de fin du titre renuméroté', () => {
    expect(setFirstSceneNumber('### Scène 1 - Le bal  \nTexte', 2)).toBe('### Scène 2 - Le bal\nTexte');
  });

  it('ne change rien si le premier titre de scène n’est pas numéroté', () => {
    const content = '### Prologue\n### Scène 2';

    expect(setFirstSceneNumber(content, 1)).toBe(content);
  });

  it('ne change rien sans titre de scène', () => {
    const content = '# Hamlet\n#### Scène 1\nTexte';

    expect(setFirstSceneNumber(content, 3)).toBe(content);
  });
});

describe('usesContinuousNumbering', () => {
  it('renvoie faux si le deuxième acte recommence à la scène 1', () => {
    expect(usesContinuousNumbering([
      '## Acte I', '### Scène 1', '### Scène 2', '## Acte II', '### Scène 1',
    ])).toBe(false);
  });

  it('renvoie vrai si le deuxième acte poursuit la numérotation', () => {
    expect(usesContinuousNumbering([
      '## Acte I', '### Scène 1', '### Scène 2', '## Acte II', '### Scène 3',
    ])).toBe(true);
  });

  it('se décide sur le premier acte après le premier qui contient une scène', () => {
    expect(usesContinuousNumbering([
      '## Acte I', '### Scène 1', '## Acte II', '## Acte III', '### Scène 5',
    ])).toBe(true);
  });

  it('ignore les scènes non numérotées en tête d’acte', () => {
    expect(usesContinuousNumbering([
      '## Acte I', '### Scène 1', '## Acte II', '### Prologue', '### Scène 2',
    ])).toBe(true);
  });

  it('renvoie faux pour un seul acte ou sans acte', () => {
    expect(usesContinuousNumbering(['## Acte I', '### Scène 1', '### Scène 4'])).toBe(false);
    expect(usesContinuousNumbering(['### Scène 3', '### Scène 4'])).toBe(false);
  });

  it('ne compte pas un titre « # » comme un acte', () => {
    expect(usesContinuousNumbering(['## Acte I', '### Scène 1', '# Épilogue', '### Scène 2'])).toBe(false);
  });

  it('ignore le frontmatter', () => {
    expect(usesContinuousNumbering([
      '---', '## a', '---', '## Acte I', '### Scène 1', '## Acte II', '### Scène 2',
    ])).toBe(true);
  });
});

describe('renumberHeadings', () => {
  const lines = [
    '# Hamlet',
    '## Acte I - Le château',
    '### Scène 1 - Remparts',
    'texte',
    '### Scène 3 - Salle',
    '### Prologue',
    '## Acte III - La cour',
    '### Scène 1',
    '### Scène 2b - Intermède',
  ];

  it('numérote les actes à la suite et les scènes à partir de 1 dans chaque acte', () => {
    expect(renumberHeadings(lines)).toEqual([
      { line: 4, text: '### Scène 2 - Salle' },
      { line: 6, text: '## Acte II - La cour' },
      { line: 8, text: '### Scène 2 - Intermède' },
    ]);
  });

  it('numérote les scènes à la suite d’un acte à l’autre en mode continu', () => {
    expect(renumberHeadings(lines, true)).toEqual([
      { line: 4, text: '### Scène 2 - Salle' },
      { line: 6, text: '## Acte II - La cour' },
      { line: 7, text: '### Scène 3' },
      { line: 8, text: '### Scène 4 - Intermède' },
    ]);
  });

  it('détecte la numérotation continue quand elle n’est pas précisée', () => {
    expect(renumberHeadings(['## Acte I', '### Scène 1', '## Acte II', '### Scène 2', '### Scène 5'])).toEqual([
      { line: 4, text: '### Scène 3' },
    ]);
  });

  it('garde le style des numéros d’acte : chiffres, romains minuscules, casse du mot', () => {
    expect(renumberHeadings(['## ACTE 1', '## acte iii', '## Acte X - Fin'])).toEqual([
      { line: 1, text: '## acte ii' },
      { line: 2, text: '## Acte III - Fin' },
    ]);
  });

  it('remet les scènes à 1 après un titre « ## » qui n’est pas un acte, sans le compter', () => {
    expect(renumberHeadings(['## Acte I', '### Scène 1', '## Prologue', '### Scène 5', '## Acte 7'], false)).toEqual([
      { line: 3, text: '### Scène 1' },
      { line: 4, text: '## Acte 2' },
    ]);
  });

  it('compte un titre « ## » qui n’est pas un acte pour détecter la numérotation continue', () => {
    expect(renumberHeadings(['## Acte I', '### Scène 1', '## Prologue', '### Scène 5', '## Acte 7'])).toEqual([
      { line: 3, text: '### Scène 2' },
      { line: 4, text: '## Acte 2' },
    ]);
  });

  it('ne reconnaît pas « Acte Ier » ni « Acte unique » comme des actes numérotés', () => {
    expect(renumberHeadings(['## Acte Ier', '## Acte unique', '## Acte V'])).toEqual([{ line: 2, text: '## Acte I' }]);
  });

  it('produit une modification qui retire les espaces de fin, même si le numéro est bon', () => {
    expect(renumberHeadings(['## Acte I  ', '### Scène 1 '])).toEqual([
      { line: 0, text: '## Acte I' },
      { line: 1, text: '### Scène 1' },
    ]);
  });

  it('retire la marque « (nouveau) » des scènes', () => {
    expect(renumberHeadings(['### Scène 1', '### Scène 1 (nouveau) - Le bal'])).toEqual([
      { line: 1, text: '### Scène 2 - Le bal' },
    ]);
  });

  it('ignore le frontmatter', () => {
    expect(renumberHeadings(['---', '### Scène 9', '---', '### Scène 4'])).toEqual([{ line: 3, text: '### Scène 1' }]);
  });

  it('ne renvoie rien pour une pièce déjà bien numérotée', () => {
    expect(renumberHeadings(['## Acte I', '### Scène 1', '### Scène 2', '## Acte II', '### Scène 1'])).toEqual([]);
  });
});

describe('applyLineEdits', () => {
  it('remplace les lignes visées dans une copie', () => {
    const lines = ['a', 'b', 'c'];

    const out = applyLineEdits(lines, [{ line: 0, text: 'A' }, { line: 2, text: 'C' }]);

    expect(out).toEqual(['A', 'b', 'C']);
    expect(lines).toEqual(['a', 'b', 'c']);
  });
});

describe('nextSceneHeading', () => {
  it('reprend la scène précédente du même acte avec le numéro suivant et son titre', () => {
    // NOTE: comportement actuel discutable : la nouvelle scène hérite du sous-titre de la précédente (« - Le bal »).
    expect(nextSceneHeading(['## Acte I', '### Scène 2 - Le bal', 'texte'], 3)).toBe('### Scène 3 - Le bal');
  });

  it('garde le style romain minuscule de la scène précédente', () => {
    expect(nextSceneHeading(['### Scène iv', 'texte'], 2)).toBe('### Scène v');
  });

  it('passe le suffixe intercalaire de la scène précédente', () => {
    expect(nextSceneHeading(['### Scène 2b', 'texte'], 2)).toBe('### Scène 3');
  });

  it('saute les scènes non numérotées en remontant', () => {
    expect(nextSceneHeading(['### Scène 2', '### Prologue', 'texte'], 3)).toBe('### Scène 3');
  });

  it('ne remonte pas au-delà d’un titre d’acte et prend la scène suivante, renumérotée 1', () => {
    expect(nextSceneHeading(['## Acte I', '### Scène 2', '## Acte II', '### Scène IV - Fin'], 3)).toBe('### Scène I - Fin');
  });

  it('cherche la scène suivante au-delà des actes', () => {
    expect(nextSceneHeading(['## Acte I', 'texte', '## Acte II', '### Scène 7'], 1)).toBe('### Scène 1');
  });

  it('propose « ### Scène 1 » sans aucune scène', () => {
    expect(nextSceneHeading([], 0)).toBe('### Scène 1');
    expect(nextSceneHeading(['## Acte I', '### Scène 2'], 2)).toBe('### Scène 3');
    expect(nextSceneHeading(['## Acte I', 'texte'], 2)).toBe('### Scène 1');
  });
});
