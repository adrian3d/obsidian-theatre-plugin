import { describe, expect, it } from 'vitest';
import {
  COMMON_ASIDES,
  COMMON_STAGES,
  collectStageDirections,
  mergeUsage,
  rankStageSuggestions,
  type StageUsage,
} from '../../src/stages';

describe('listes de didascalies courantes', () => {
  it('propose les didascalies seules sur leur ligne dans cet ordre', () => {
    expect(COMMON_STAGES).toEqual([
      'Un temps.', 'Un long temps.', 'Silence.', 'Un long silence.',
      'Il entre.', 'Elle entre.', 'Ils entrent.', 'Il sort.', 'Elle sort.', 'Ils sortent.',
      'Noir.', 'Lumière.', 'La lumière baisse.', 'Musique.', 'Rideau.',
    ]);
  });

  it('propose les didascalies en ligne entre parenthèses dans cet ordre', () => {
    expect(COMMON_ASIDES).toEqual([
      '(à part)', '(un temps)', '(bas)', '(haut)', '(à voix basse)', '(riant)', '(souriant)',
      '(ironique)', '(hésitant)', '(hésitante)', '(se retournant)', '(montrant la porte)',
    ]);
  });
});

describe('collectStageDirections', () => {
  it('compte les didascalies seules sur leur ligne et celles en ligne des répliques et de leurs suites', () => {
    const content = [
      '---',
      'note: "*Rideau.*"',
      '---',
      '*Il entre.*',
      '**HAMLET :** Être *(à part)* ou ne pas être *(un temps)* voilà.',
      'Suite *(à part)* encore.',
      '* Il entre. *',
      '',
      '*(riant)*',
      'Texte libre *(bas)* hors réplique.',
      '**OPHÉLIE :** *(riant (fort))* Non.',
    ].join('\n');

    expect(collectStageDirections(content)).toEqual({
      lines: new Map([['Il entre.', 2], ['(riant)', 1]]),
      asides: new Map([['(à part)', 2], ['(un temps)', 1]]),
    });
  });

  it('renvoie des tables vides pour un texte sans didascalie', () => {
    expect(collectStageDirections('**HAMLET :** Être.')).toEqual({ lines: new Map(), asides: new Map() });
  });
});

describe('mergeUsage', () => {
  it('ajoute les décomptes d’une scène à ceux de la pièce', () => {
    const into: StageUsage = {
      lines: new Map([['Il sort.', 2]]),
      asides: new Map([['(bas)', 1]]),
    };
    const from: StageUsage = {
      lines: new Map([['Il sort.', 1], ['Noir.', 3]]),
      asides: new Map([['(haut)', 4]]),
    };

    mergeUsage(into, from);

    expect(into).toEqual({
      lines: new Map([['Il sort.', 3], ['Noir.', 3]]),
      asides: new Map([['(bas)', 1], ['(haut)', 4]]),
    });
    expect(from.lines).toEqual(new Map([['Il sort.', 1], ['Noir.', 3]]));
  });
});

describe('rankStageSuggestions', () => {
  const common = ['Un temps.', 'Il sort.', 'Noir.'];

  it('met les didascalies employées en tête, les plus fréquentes d’abord puis par ordre alphabétique', () => {
    const used = new Map([['Elle rit.', 1], ['Ils dansent.', 3], ['Elle pleure.', 1]]);

    expect(rankStageSuggestions(used, common, '')).toEqual([
      'Ils dansent.', 'Elle pleure.', 'Elle rit.', 'Un temps.', 'Il sort.', 'Noir.',
    ]);
  });

  it('n’ajoute pas une didascalie courante déjà employée, même avec une autre casse ou sans accent', () => {
    const used = new Map([['il sort.', 2], ['NOIR.', 1]]);

    expect(rankStageSuggestions(used, common, '')).toEqual(['il sort.', 'NOIR.', 'Un temps.']);
  });

  it('filtre et classe selon la recherche', () => {
    const used = new Map([['Il rit.', 1]]);

    expect(rankStageSuggestions(used, ['Un temps.', 'Il sort.', 'Silence.', 'Lumière.'], 'si')).toEqual(['Silence.']);
    expect(rankStageSuggestions(used, common, 'so')).toEqual(['Il sort.']);
    expect(rankStageSuggestions(used, common, 'i')).toEqual(['Il rit.', 'Il sort.', 'Noir.']);
  });

  it('renvoie une liste vide sans correspondance', () => {
    expect(rankStageSuggestions(new Map(), common, 'xyz')).toEqual([]);
  });
});
