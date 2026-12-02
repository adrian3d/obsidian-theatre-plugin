import { describe, expect, it } from 'vitest';
import { groupBlocks, groupValue, hasGroups } from '../../src/groups';

describe('groupValue', () => {
  it('lit la propriété groupe : texte, nombre, premier élément d’une liste ; rien si vide', () => {
    expect(groupValue(' Les Capulet ')).toBe('Les Capulet');
    expect(groupValue(['La cour', 'Les gardes'])).toBe('La cour');
    expect(groupValue(2)).toBe('2');
    expect([groupValue(''), groupValue(null), groupValue([]), groupValue(undefined)]).toEqual([null, null, null, null]);
  });
});

describe('groupBlocks', () => {
  const item = (name: string, group: string | null) => ({ name, group });

  it('garde l’ordre reçu : chaque groupe à la place de son premier membre, sans casse ; sans groupe à la fin', () => {
    const blocks = groupBlocks(
      [item('ROMÉO', 'Montaigu'), item('FRÈRE LAURENT', null), item('JULIETTE', 'Capulet'), item('BENVOLIO', 'montaigu')],
      i => i.group,
    );
    expect(blocks.map(b => [b.group, b.items.map(i => i.name)])).toEqual([
      ['Montaigu', ['ROMÉO', 'BENVOLIO']],
      ['Capulet', ['JULIETTE']],
      [null, ['FRÈRE LAURENT']],
    ]);
    expect(hasGroups(blocks)).toBe(true);
  });

  it('sans aucun groupe : un seul bloc sans nom, et rien à afficher comme groupe', () => {
    const blocks = groupBlocks([item('A', null), item('B', null)], i => i.group);
    expect(blocks).toEqual([{ group: null, items: [item('A', null), item('B', null)] }]);
    expect(hasGroups(blocks)).toBe(false);
    expect(groupBlocks([], () => null)).toEqual([{ group: null, items: [] }]);
  });
});
