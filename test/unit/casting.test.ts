import { describe, expect, it } from 'vitest';
import { actorTotals, analyseCasting, castingPageMarkdown, issueMessage, isRoleKey, readCasting, sceneTurns } from '../../src/casting';
import { buildPresence, type SceneText } from '../../src/presence';

const scene = (title: string, ...lines: string[]): SceneText => ({ act: null, title, content: lines.join('\n') });

function analyse(scenes: SceneText[], cast: string[], casting: Record<string, string>) {
  return analyseCasting(scenes, buildPresence(scenes, cast).rows, readCasting(casting));
}

describe('readCasting', () => {
  it('ne lit comme rôles que les propriétés en capitales qui ont un comédien', () => {
    const casting = readCasting({ HAMLET: '  Camille   Roux ', 'LE SPECTRE': 'Marc', tags: 'théâtre', OPHÉLIE: '', POLONIUS: null, YORICK: 3 });
    expect([...casting]).toEqual([['HAMLET', 'Camille Roux'], ['LE SPECTRE', 'Marc']]);
    expect(readCasting(undefined).size).toBe(0);
  });

  it('reconnaît un nom de rôle à ses capitales', () => {
    expect(isRoleKey('OPHÉLIE')).toBe(true);
    expect(isRoleKey('LE ROI 2')).toBe(true);
    expect(isRoleKey('tags')).toBe(false);
    expect(isRoleKey('Hamlet')).toBe(false);
    expect(isRoleKey('2')).toBe(false);
  });
});

describe('sceneTurns', () => {
  it('donne les interlocuteurs dans l’ordre, notes écartées', () => {
    expect(sceneTurns('**A :** un\n\n**b :** deux\n\n%% **C :** note %%\n\n**A :** trois')).toEqual(['A', 'B', 'A']);
  });
});

describe('analyseCasting', () => {
  it('deux rôles d’un comédien qui se donnent la réplique : incohérent', () => {
    const { issues, actors } = analyse([scene('Scène 1', '**A :** un', '', '**B :** deux', '', '**A :** trois')], ['A', 'B'], { A: 'Léa', B: 'Léa' });
    expect(issues).toEqual([{ kind: 'together', actor: 'Léa', roles: ['A', 'B'], scene: 0 }]);
    expect(actors[0].cells[0]).toEqual({ replies: 3, roles: ['A', 'B'], issue: 'together' });
  });

  it('l’un quitte la scène avant que l’autre parle : changement rapide, dans l’ordre d’entrée', () => {
    const { issues } = analyse([scene('Scène 1', '**B :** un', '', '**C :** x', '', '**A :** deux')], ['A', 'B', 'C'], { A: 'Léa', B: 'Léa', C: 'Marc' });
    expect(issues).toEqual([{ kind: 'quick-change', actor: 'Léa', roles: ['B', 'A'], scene: 0 }]);
  });

  it('deux répliques qui se suivent : pas le temps de changer de rôle', () => {
    const { issues } = analyse([scene('Scène 1', '**C :** x', '', '**A :** un', '', '**B :** deux')], ['A', 'B', 'C'], { A: 'Léa', B: 'Léa', C: 'Marc' });
    expect(issues.map(i => i.kind)).toEqual(['together']);
  });

  it('un rôle seulement nommé dans une didascalie : à vérifier, le rôle qui parle en premier', () => {
    const { issues, actors } = analyse(
      [scene('Scène 1', '*Entre le SPECTRE.*', '', '**POLONIUS :** Monseigneur.')],
      ['POLONIUS', 'SPECTRE'],
      { POLONIUS: 'Marc', SPECTRE: 'Marc' },
    );
    expect(issues).toEqual([{ kind: 'mention', actor: 'Marc', roles: ['POLONIUS', 'SPECTRE'], scene: 0 }]);
    expect(actors[0].cells[0]).toEqual({ replies: 1, roles: ['POLONIUS', 'SPECTRE'], issue: 'mention' });
  });

  it('des rôles dans des scènes différentes ne se gênent pas', () => {
    const { issues } = analyse([scene('S1', '**A :** un'), scene('S2', '**B :** deux')], ['A', 'B'], { A: 'Léa', B: 'Léa' });
    expect(issues).toEqual([]);
  });

  it('additionne répliques, mots et scènes de chaque comédien, du plus chargé au plus léger', () => {
    const scenes = [scene('S1', '**A :** un deux', '', '**C :** trois'), scene('S2', '**B :** quatre cinq six')];
    const { actors, unassigned, unknown } = analyse(scenes, ['A', 'B', 'C', 'D'], { A: 'Léa', B: 'Léa', C: 'Marc', FANTÔME: 'Zoé' });

    expect(actors.map(a => [a.actor, a.roles, a.replies, a.words, a.scenes])).toEqual([
      ['Léa', ['A', 'B'], 2, 5, 2],
      ['Marc', ['C'], 1, 1, 1],
    ]);
    expect(unassigned).toEqual(['D']);
    expect(unknown).toEqual(['FANTÔME']);
  });

  it('range les conflits par scène, le plus grave d’abord', () => {
    const scenes = [
      scene('S1', '**A :** a', '', '**D :** d', '', '**B :** b', '', '*C passe.*'),
      scene('S2', '**A :** a', '', '**B :** b', '', '**A :** a'),
    ];
    const { issues } = analyse(scenes, ['A', 'B', 'C', 'D'], { A: 'Léa', B: 'Léa', C: 'Léa', D: 'Marc' });
    expect(issues.map(i => [i.scene, i.kind])).toEqual([[0, 'quick-change'], [0, 'mention'], [0, 'mention'], [1, 'together']]);
  });
});

describe('actorTotals', () => {
  it('additionne les rôles de chaque comédien, du plus chargé au plus léger, sans comédien à la fin', () => {
    const stats: [string, { replies: number; words: number }][] = [
      ['A', { replies: 2, words: 10 }], ['B', { replies: 1, words: 30 }], ['C', { replies: 4, words: 20 }], ['D', { replies: 1, words: 50 }],
    ];
    expect(actorTotals(stats, readCasting({ A: 'Léa', C: 'Léa', B: 'Marc' }))).toEqual([
      { actor: 'Léa', roles: ['A', 'C'], replies: 6, words: 30 },
      { actor: 'Marc', roles: ['B'], replies: 1, words: 30 },
      { actor: null, roles: ['D'], replies: 1, words: 50 },
    ]);
  });
});

describe('issueMessage', () => {
  it('dit le comédien, les rôles et la nature du conflit', () => {
    expect(issueMessage({ kind: 'together', actor: 'Léa', roles: ['A', 'B'], scene: 0 })).toBe('Léa joue A et B, qui se donnent la réplique.');
    expect(issueMessage({ kind: 'quick-change', actor: 'Léa', roles: ['A', 'B'], scene: 0 })).toBe('Léa quitte A pour B au cours de la scène : changement rapide.');
    expect(issueMessage({ kind: 'mention', actor: 'Léa', roles: ['A', 'B'], scene: 0 })).toBe('Léa joue A, et B est nommé dans une didascalie de la scène : y paraît-il ?');
  });
});

describe('castingPageMarkdown', () => {
  it('explique la page sous son titre', () => {
    expect(castingPageMarkdown()).toMatch(/^# Répartition des rôles\n\nUne propriété par rôle/);
  });
});
