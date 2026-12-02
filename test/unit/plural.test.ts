import { describe, expect, it } from 'vitest';
import { count, plural } from '../../src/plural';

describe('plural', () => {
  it('garde le singulier pour 0 et 1, comme en français', () => {
    expect(plural(0, 'réplique')).toBe('0 réplique');
    expect(plural(1, 'réplique')).toBe('1 réplique');
    expect(plural(2, 'réplique')).toBe('2 répliques');
  });

  it('prend le pluriel donné quand il n’est pas en « s »', () => {
    expect(plural(3, 'scène renumérotée', 'scènes renumérotées')).toBe('3 scènes renumérotées');
  });

  it('sépare les milliers', () => {
    expect(count(12345)).toBe((12345).toLocaleString('fr-FR'));
    expect(plural(1200, 'mot')).toBe(`${count(1200)} mots`);
  });
});
