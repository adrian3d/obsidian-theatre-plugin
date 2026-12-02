import { describe, expect, it } from 'vitest';
import { groupBlocks, groupHues, groupValue, hasGroups } from '../../src/groups';
import { hueFor } from '../../src/cast';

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

describe('groupHues', () => {
  const distance = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

  it('donne à chaque groupe sa part du cercle, à ses membres des teintes voisines et distinctes ; rien pour les sans-groupe', () => {
    const hues = groupHues(groupBlocks(['ROMÉO', 'JULIETTE', 'BENVOLIO', 'TYBALT', 'FRÈRE LAURENT'],
      n => ({ ROMÉO: 'Montaigu', BENVOLIO: 'Montaigu', JULIETTE: 'Capulet', TYBALT: 'Capulet' } as Record<string, string>)[n] ?? null));

    const montaigu = hues.groups.get('montaigu')!;
    const capulet  = hues.groups.get('capulet')!;
    expect(montaigu).toBe(hueFor('Montaigu'));
    expect(distance(montaigu, capulet)).toBe(180);
    expect([hues.members.get('ROMÉO'), hues.members.get('BENVOLIO')]).toEqual([(montaigu + 348) % 360, (montaigu + 12) % 360]);
    expect(distance(hues.members.get('JULIETTE')!, capulet)).toBe(12);
    expect(hues.members.has('FRÈRE LAURENT')).toBe(false);
  });

  it('resserre les membres d’un grand groupe pour qu’il ne déborde pas sur le voisin', () => {
    const names = Array.from({ length: 11 }, (_, i) => `P${i}`);
    const hues  = groupHues(groupBlocks([...names, 'X'], n => (n === 'X' ? 'B' : 'A')));
    const spread = names.map(n => distance(hues.members.get(n)!, hues.groups.get('a')!));
    expect(Math.max(...spread)).toBeLessThanOrEqual(54);
    expect(new Set(names.map(n => hues.members.get(n))).size).toBe(11);
  });

  it('sans groupe : aucune teinte', () => {
    expect(groupHues(groupBlocks(['A', 'B'], () => null))).toEqual({ members: new Map(), groups: new Map() });
  });
});
