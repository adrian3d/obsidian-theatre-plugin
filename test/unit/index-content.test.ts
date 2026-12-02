import { describe, expect, it } from 'vitest';
import { rebuildIndex } from '../../src/index-content';

const isScene = (linkpath: string) => linkpath.includes('Scène');

describe('rebuildIndex', () => {
  it('remplace la liste de chaque acte à sa place et conserve le reste de l’index', () => {
    const content = [
      '---',
      'personnages: x',
      '---',
      '# Hamlet',
      '',
      'Intro.',
      '',
      '## Acte I - Le château',
      '',
      '- [[Scène 1 - Remparts]]',
      '- [[Scène 2 - Ancienne]]',
      '',
      'Note sur l’acte.',
      '',
      '## Acte II - La cour',
      '',
      '- [[Acte II - La cour/Scène 1 - Salle|Scène 1 - Salle]]',
      '',
    ].join('\n');

    const out = rebuildIndex(content, [
      { heading: 'Acte I - Le château', links: ['[[Scène 1 - Remparts]]', '[[Scène 2 - Nouvelle]]'] },
      { heading: 'Acte II - La cour', links: ['[[Acte II - La cour/Scène 1 - Salle|Scène 1 - Salle]]'] },
    ], isScene);

    expect(out).toBe([
      '---',
      'personnages: x',
      '---',
      '# Hamlet',
      '',
      'Intro.',
      '',
      '## Acte I - Le château',
      '',
      '- [[Scène 1 - Remparts]]',
      '- [[Scène 2 - Nouvelle]]',
      '',
      'Note sur l’acte.',
      '',
      '## Acte II - La cour',
      '',
      '- [[Acte II - La cour/Scène 1 - Salle|Scène 1 - Salle]]',
      '',
    ].join('\n'));
  });

  it('ajoute en fin d’index la section d’un acte absent', () => {
    expect(rebuildIndex('# Hamlet\n', [{ heading: 'Acte III', links: ['[[Scène 1]]'] }], isScene))
      .toBe('# Hamlet\n\n## Acte III\n\n- [[Scène 1]]\n');
  });

  it('place les scènes d’une pièce sans actes avant le premier titre « ## »', () => {
    expect(rebuildIndex('# Hamlet\n\n- [[Scène 1]]\n', [{ heading: null, links: ['[[Scène 1]]', '[[Scène 2]]'] }], isScene))
      .toBe('# Hamlet\n\n- [[Scène 1]]\n- [[Scène 2]]\n');
  });

  it('insère la liste à la fin d’un acte sans lien, avant les lignes vides', () => {
    const content = '# H\n\n## Acte I\n\nTexte libre.\n\n## Acte II\n';

    expect(rebuildIndex(content, [{ heading: 'Acte I', links: ['[[S1]]'] }], () => true))
      .toBe('# H\n\n## Acte I\n\nTexte libre.\n\n- [[S1]]\n\n## Acte II\n');
  });

  it('insère la liste juste sous le titre d’un acte vide', () => {
    expect(rebuildIndex('## Acte I\n', [{ heading: 'Acte I', links: ['[[S1]]'] }], () => true))
      .toBe('## Acte I\n\n- [[S1]]\n');
  });

  it('retire les liens gérés d’une section sans scènes', () => {
    expect(rebuildIndex('## Acte I\n\n- [[S1]]\n', [{ heading: 'Acte I', links: [] }], () => true))
      .toBe('## Acte I\n');
  });

  it('retire les liens gérés même sans section correspondante', () => {
    expect(rebuildIndex('# H\n\n- [[Scène 1]]\n- [[Personnages]]\n', [], isScene))
      .toBe('# H\n\n- [[Personnages]]\n');
  });

  it('conserve les liens non gérés et les lignes où le lien est accompagné de texte', () => {
    const content = '## Acte I\n\n- [[Personnages]]\n- [[Scène 1]] (brouillon)\n- [[Scène 2]]\n';

    expect(rebuildIndex(content, [{ heading: 'Acte I', links: ['[[Scène 3]]'] }], isScene))
      .toBe('## Acte I\n\n- [[Personnages]]\n- [[Scène 1]] (brouillon)\n\n- [[Scène 3]]\n');
  });

  it('reconnaît les puces « * » et « + », l’indentation, l’ancre et l’alias', () => {
    const seen: string[] = [];
    const content = '## Acte I\n  * [[ Scène 1 ]]\n+ [[Scène 2#Début|deux]]\n- [[Scène 3|trois]]\n';

    const out = rebuildIndex(content, [{ heading: 'Acte I', links: ['[[X]]'] }], p => { seen.push(p); return true; });

    expect(seen).toEqual(['Scène 1', 'Scène 2', 'Scène 3']);
    expect(out).toBe('## Acte I\n\n- [[X]]\n');
  });

  it('fait correspondre les titres d’acte sans tenir compte des espaces multiples', () => {
    expect(rebuildIndex('##   Acte  I\n- [[S1]]\n', [{ heading: 'Acte I', links: ['[[S2]]'] }], () => true))
      .toBe('##   Acte  I\n\n- [[S2]]\n');
  });

  it('ne prend pas un titre « ### » pour une section', () => {
    expect(rebuildIndex('### Acte I\n', [{ heading: 'Acte I', links: ['[[S1]]'] }], () => true))
      .toBe('### Acte I\n\n## Acte I\n\n- [[S1]]\n');
  });

  it('ignore les liens du frontmatter', () => {
    expect(rebuildIndex('---\n- [[Scène 1]]\n---\n# H\n', [], isScene)).toBe('---\n- [[Scène 1]]\n---\n# H\n');
  });

  it('retire les lignes vides en tête et réduit les lignes vides multiples', () => {
    expect(rebuildIndex('\n\n# H\n\n\n\nTexte\n\n\n', [], () => true)).toBe('# H\n\nTexte\n');
  });
});
