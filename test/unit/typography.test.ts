import { describe, expect, it } from 'vitest';
import { frenchTypography } from '../../src/typography';

const NBSP = '\u00A0';
const NNBSP = '\u202F';

describe('frenchTypography', () => {
  it.each([
    ['Hélas...', 'Hélas…'],
    ['Hélas....', 'Hélas….'],
    ['oui -- non', 'oui — non'],
    ['--Oui', '—Oui'],
    ['---', '---'],
    ['a--b', 'a—b'],
    ['C\'est', 'C’est'],
    ['', ''],
  ])('transforme « %s » en « %s »', (input, output) => {
    expect(frenchTypography(input)).toBe(output);
  });

  it('remplace les guillemets droits par des chevrons avec espaces insécables', () => {
    expect(frenchTypography('Il dit "  Bonjour "')).toBe(`Il dit «${NBSP}Bonjour${NBSP}»`);
  });

  it('normalise les espaces à l’intérieur des chevrons', () => {
    expect(frenchTypography('«Bonjour»')).toBe(`«${NBSP}Bonjour${NBSP}»`);
    expect(frenchTypography('«   Bonjour  »')).toBe(`«${NBSP}Bonjour${NBSP}»`);
  });

  it.each([
    ['Quoi?', `Quoi${NNBSP}?`],
    ['Quoi ?', `Quoi${NNBSP}?`],
    ['Viens !', `Viens${NNBSP}!`],
    ['un ; deux', `un${NNBSP}; deux`],
    ['(?)', '(?)'],
    ['? seul', '? seul'],
  ])('place une espace fine insécable avant ; ! ? dans « %s »', (input, output) => {
    expect(frenchTypography(input)).toBe(output);
  });

  it('ne traite que le premier signe d’une suite « !? »', () => {
    // NOTE: comportement actuel discutable : le « ? » de « !? » ne reçoit pas d’espace fine.
    expect(frenchTypography('Quoi !?')).toBe(`Quoi${NNBSP}!?`);
  });

  it.each([
    ['HAMLET: Être', `HAMLET${NBSP}: Être`],
    ['Note : voir', `Note${NBSP}: voir`],
    ['Il est 10:30', 'Il est 10:30'],
    ['https://exemple.fr', 'https://exemple.fr'],
    [': début', ': début'],
  ])('gère l’espace insécable avant les deux-points dans « %s »', (input, output) => {
    expect(frenchTypography(input)).toBe(output);
  });

  it('combine toutes les règles dans une réplique', () => {
    expect(frenchTypography('Il dit : "C\'est fini..." -- vraiment ?'))
      .toBe(`Il dit${NBSP}: «${NBSP}C’est fini…${NBSP}» — vraiment${NNBSP}?`);
  });
});
