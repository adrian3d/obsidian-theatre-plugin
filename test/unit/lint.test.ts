import { describe, expect, it } from 'vitest';
import { malformedReplique, nameIssueMessage } from '../../src/lint';

const COLON_OUTSIDE = 'Réplique non reconnue : les deux-points doivent être dans le gras (**NOM :**).';
const SPACE_BEFORE_CLOSE = 'Réplique non reconnue : pas d’espace avant les ** de fermeture (**NOM :**).';
const NOT_BOLD = 'Réplique non reconnue : le nom doit être en gras (**NOM :**).';

describe('malformedReplique', () => {
  it('signale les deux-points hors du gras dans « **HAMLET** : Être »', () => {
    expect(malformedReplique('**HAMLET** : Être')).toEqual({ from: 0, to: 12, message: COLON_OUTSIDE });
  });

  it('décale la plage de l’indentation dans «   **HAMLET**: Être »', () => {
    expect(malformedReplique('  **HAMLET**: Être')).toEqual({ from: 2, to: 13, message: COLON_OUTSIDE });
  });

  it('signale l’espace avant les ** de fermeture dans « **HAMLET : ** Être »', () => {
    expect(malformedReplique('**HAMLET : ** Être')).toEqual({ from: 0, to: 13, message: SPACE_BEFORE_CLOSE });
  });

  it.each([
    ['HAMLET : Être', 8],
    ['HAMLET: Être', 7],
    ['OPHÉLIE :', 9],
    ['LE ROI : Silence', 8],
    ['JEAN-PAUL II : Oui', 14],
    ['M. X : Bonjour', 6],
  ])('signale le nom hors gras dans « %s »', (line, to) => {
    expect(malformedReplique(line)).toEqual({ from: 0, to, message: NOT_BOLD });
  });

  it('signale un nom hors gras indenté', () => {
    expect(malformedReplique('    HAMLET : Être')).toEqual({ from: 4, to: 12, message: NOT_BOLD });
  });

  it.each([
    '**HAMLET :** Être ou ne pas être.',
    '**HAMLET:** Être',
    'Hamlet : Être',
    'A : Être',
    'NOTE:https://exemple.fr',
    'Il dit : « Viens ».',
    '*Il sort.*',
    '',
  ])('ne signale rien pour « %s »', line => {
    expect(malformedReplique(line)).toBeNull();
  });
});

describe('nameIssueMessage', () => {
  it('propose le personnage proche pour une faute de frappe', () => {
    expect(nameIssueMessage('HAMLT', { kind: 'typo', suggestion: 'HAMLET' })).toBe(
      'Faute de frappe ? Personnage proche : HAMLET. Clic droit → « Renommer le personnage » pour corriger dans toute la pièce.',
    );
  });

  it('signale un personnage absent de la distribution', () => {
    expect(nameIssueMessage('LAERTE', { kind: 'not-in-cast' })).toBe(
      'LAERTE n’est pas dans la distribution (personnages: dans l’en-tête de la pièce).',
    );
  });
});
