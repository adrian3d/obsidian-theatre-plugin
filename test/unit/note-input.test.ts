import { describe, expect, it } from 'vitest';
import { calloutInputAt } from '../../src/note-input';

describe('calloutInputAt', () => {
  it('reconnaît le déclencheur commun des rapports et des notes', () => {
    expect(calloutInputAt('> [')).toEqual({ stage: 'callout', start: 2, query: '' });
    expect(calloutInputAt('  > [!n')).toEqual({ stage: 'callout', start: 4, query: 'n' });
    expect(calloutInputAt('> [!rap')).toEqual({ stage: 'callout', start: 2, query: 'rap' });
    expect(calloutInputAt('> [!note')).toEqual({ stage: 'callout', start: 2, query: 'note' });
  });

  it('ignore les autres encadrés, les liens et le texte hors citation', () => {
    expect(calloutInputAt('> [!unknown')).toBeNull();
    expect(calloutInputAt('> [[lien')).toBeNull();
    expect(calloutInputAt('Texte [!note')).toBeNull();
  });

  it('reconnaît > seul sur une ligne vide, avec ou sans espace après', () => {
    expect(calloutInputAt('>')).toEqual({ stage: 'callout', start: 1, query: '', bare: true });
    expect(calloutInputAt('  > ', '  ')).toEqual({ stage: 'callout', start: 3, query: '', bare: true });
    expect(calloutInputAt('> ', 'texte')).toBeNull();
    expect(calloutInputAt('> citation')).toBeNull();
  });
});
