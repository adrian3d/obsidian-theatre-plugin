import { describe, expect, it } from 'vitest';
import { checkCoherence, stageMentions, type CoherenceInput } from '../../src/coherence';
import type { RelationStep } from '../../src/relations';

const link = (from: string, kind: string, to: string) => ({ from, kind, to });

const base = (over: Partial<CoherenceInput> = {}): CoherenceInput => ({
  characters: ['MARTHE', 'PAUL', 'CLAIRE'],
  cast:       [],
  scenes:     [{ title: 'S1', act: null }, { title: 'S2', act: null }],
  replies:    { MARTHE: [1, 1], PAUL: [1, 1], CLAIRE: [1, 1] },
  links:      [],
  steps:      [],
  ages:       {},
  sheets:     { MARTHE: 'P/Personnages/MARTHE.md', PAUL: 'P/Personnages/PAUL.md' },
  mentioned:  new Set(),
  ...over,
});

const codes = (input: CoherenceInput) => checkCoherence(input).map(i => [i.code, i.severity, i.message]);

describe('parenté', () => {
  it('l’enfant d’un parent ne peut pas être aussi son frère ou sa sœur', () => {
    const issues = checkCoherence(base({ links: [link('PAUL', 'parents', 'MARTHE'), link('MARTHE', 'enfants', 'PAUL'), link('PAUL', 'fratrie', 'MARTHE')] }))
      .filter(i => i.domain === 'kinship');
    expect(issues.map(i => [i.code, i.severity, i.message, i.characters])).toEqual([
      ['kin-sibling-ancestor', 'error', 'PAUL est à la fois enfant et frère ou sœur de MARTHE.', ['PAUL', 'MARTHE']],
    ]);
    expect(issues[0].at).toEqual({ file: 'P/Personnages/PAUL.md', line: null });
  });

  it('ni frère ou sœur de son grand-parent ou d’un ancêtre plus lointain', () => {
    const links = [link('PAUL', 'parents', 'MARTHE'), link('MARTHE', 'parents', 'ROSE'), link('ROSE', 'parents', 'ANNE'), link('PAUL', 'fratrie', 'ROSE'), link('ANNE', 'fratrie', 'PAUL')];
    expect(codes(base({ links })).filter(([c]) => c === 'kin-sibling-ancestor').map(([, , m]) => m)).toEqual([
      'PAUL est à la fois petit-enfant et frère ou sœur de ROSE.',
      'PAUL est à la fois descendant et frère ou sœur de ANNE.',
    ]);
  });

  it('ni son propre parent, ni l’ancêtre de ses ancêtres', () => {
    expect(codes(base({ links: [link('PAUL', 'parents', 'PAUL'), link('MARTHE', 'conjoint', 'MARTHE')] })).filter(([c]) => c === 'kin-self')).toEqual([
      ['kin-self', 'error', 'PAUL est déclaré son propre parent.'],
      ['kin-self', 'error', 'MARTHE est déclaré son propre conjoint.'],
    ]);
    expect(codes(base({ links: [link('PAUL', 'parents', 'MARTHE'), link('MARTHE', 'parents', 'PAUL')] })).filter(([c]) => c === 'kin-cycle')).toEqual([
      ['kin-cycle', 'error', 'MARTHE et PAUL sont chacun le parent de l’autre.'],
    ]);
    expect(codes(base({ links: [link('A', 'parents', 'B'), link('B', 'parents', 'C'), link('C', 'parents', 'A')] })).filter(([c]) => c === 'kin-cycle').map(([, , m]) => m)).toEqual([
      'A, B, C sont chacun l’ancêtre des autres : la filiation tourne en rond.',
    ]);
  });

  it('âges : un parent plus jeune que son enfant est incohérent, à peine plus âgé est à vérifier', () => {
    const links = [link('PAUL', 'parents', 'MARTHE'), link('CLAIRE', 'parents', 'MARTHE')];
    expect(codes(base({ links, ages: { MARTHE: 30, PAUL: 31, CLAIRE: 22 } })).filter(([c]) => c.startsWith('kin-age'))).toEqual([
      ['kin-age', 'error', 'MARTHE (30 ans) n’est pas plus âgé que son enfant PAUL (31 ans).'],
      ['kin-age-gap', 'warning', 'MARTHE (30 ans) n’a que 8 ans de plus que son enfant CLAIRE (22 ans).'],
    ]);
  });

  it('à vérifier : conjoints de la même famille, plus de deux parents', () => {
    const links = [
      link('PAUL', 'parents', 'MARTHE'), link('PAUL', 'conjoint', 'MARTHE'),
      link('CLAIRE', 'fratrie', 'ROSE'), link('ROSE', 'conjoint', 'CLAIRE'),
      link('LÉO', 'parents', 'A'), link('LÉO', 'parents', 'B'), link('C', 'enfants', 'LÉO'),
    ];
    expect(codes(base({ links })).filter(([c]) => c === 'kin-spouse-family' || c === 'kin-many-parents')).toEqual([
      ['kin-spouse-family', 'warning', 'MARTHE et PAUL sont conjoints et liés de parent à enfant : à vérifier.'],
      ['kin-spouse-family', 'warning', 'CLAIRE et ROSE sont conjoints et frère et sœur : à vérifier.'],
      ['kin-many-parents', 'warning', 'LÉO a 3 parents : A, B, C.'],
    ]);
  });

  it('une famille cohérente ne signale rien', () => {
    const links = [link('PAUL', 'parents', 'MARTHE'), link('MARTHE', 'enfants', 'PAUL'), link('PAUL', 'fratrie', 'CLAIRE'), link('CLAIRE', 'fratrie', 'PAUL'), link('CLAIRE', 'parents', 'MARTHE'), link('MARTHE', 'enfants', 'CLAIRE')];
    expect(checkCoherence(base({ links, ages: { MARTHE: 50, PAUL: 20, CLAIRE: 18 } }))).toEqual([]);
  });
});

const step = (scene: number, from: string, to: string, nature: string, extra: Partial<RelationStep> = {}): RelationStep =>
  ({ scene, sceneTitle: scene < 0 ? 'Au lever du rideau' : `S${scene + 1}`, from, to, mutual: false, nature, note: '', file: `S${scene + 1}.md`, line: 3, absent: [], ...extra });

describe('liens et rapports', () => {
  it('un lien écrit dans une seule fiche propose de compléter l’autre', () => {
    const issues = checkCoherence(base({ links: [link('MARTHE', 'enfants', 'PAUL'), link('MARTHE', 'relations', 'CLAIRE'), link('CLAIRE', 'relations', 'MARTHE')] }));
    expect(issues.map(i => [i.code, i.message, i.fix])).toEqual([
      ['one-way', 'La fiche de MARTHE le dit (enfants : PAUL), celle de PAUL ne le dit pas.', { from: 'PAUL', kind: 'parents', to: 'MARTHE' }],
    ]);
  });

  it('un rapport entre deux personnages qui ne parlent jamais ensemble n’est pas joué', () => {
    const replies = { MARTHE: [1, 0], PAUL: [0, 1], CLAIRE: [0, 0] };
    expect(codes(base({ replies, steps: [step(-1, 'MARTHE', 'PAUL', 'amour')] })).filter(([c]) => c === 'never-met')).toEqual([
      ['never-met', 'warning', 'MARTHE et PAUL ont un rapport noté mais ne parlent jamais dans la même scène : il n’est pas joué.'],
    ]);
  });

  it('un repère qui cite un personnage muet dans sa scène renvoie au repère', () => {
    const issues = checkCoherence(base({ steps: [step(1, 'MARTHE', 'PAUL', 'colère', { absent: ['PAUL'], line: 7 })] }));
    expect(issues.map(i => [i.code, i.message, i.at, i.characters])).toEqual([
      ['absent', 'S2 : le rapport MARTHE → PAUL (colère) est noté, mais PAUL ne parle pas dans cette scène.', { file: 'S2.md', line: 7 }, ['MARTHE', 'PAUL']],
    ]);
  });

  it('une bascule sans rencontre depuis le rapport précédent est à vérifier', () => {
    const input = base({
      scenes: [{ title: 'S1', act: null }, { title: 'S2', act: null }, { title: 'S3', act: null }],
      replies: { MARTHE: [1, 1, 1], PAUL: [1, 0, 1], CLAIRE: [0, 0, 0] },
      steps: [step(0, 'MARTHE', 'PAUL', 'amour'), step(1, 'MARTHE', 'PAUL', 'méfiance', { absent: ['PAUL'] }), step(2, 'MARTHE', 'PAUL', 'haine')],
    });
    expect(codes(input).filter(([c]) => c === 'unmet-switch')).toEqual([]);

    const unmet = base({
      scenes: [{ title: 'S1', act: null }, { title: 'S2', act: null }, { title: 'S3', act: null }],
      replies: { MARTHE: [1, 1, 0], PAUL: [1, 0, 1], CLAIRE: [0, 0, 0] },
      steps: [step(0, 'MARTHE', 'PAUL', 'amour'), step(2, 'MARTHE', 'PAUL', 'haine', { absent: [] })],
    });
    expect(codes(unmet).filter(([c]) => c === 'unmet-switch').map(([, , m]) => m)).toEqual([
      'S3 : le rapport de MARTHE envers PAUL passe de « amour » à « haine » sans qu’ils se soient croisés depuis S1.',
    ]);
  });

  it('deux rapports différents dans la même scène : le dernier compte', () => {
    const steps = [step(0, 'MARTHE', 'PAUL', 'amour', { line: 3 }), step(0, 'MARTHE', 'PAUL', 'haine', { line: 9 })];
    const issues = checkCoherence(base({ steps })).filter(i => i.code === 'same-scene');
    expect(issues.map(i => [i.message, i.at])).toEqual([
      ['S1 : deux rapports de MARTHE envers PAUL dans la même scène (« amour » puis « haine ») ; seul le dernier compte ensuite.', { file: 'S1.md', line: 9 }],
    ]);
  });
});

describe('présence en scène', () => {
  const scenes = Array.from({ length: 6 }, (_, i) => ({ title: `Scène ${i + 1}`, act: i < 3 ? 'Acte I' : 'Acte II' }));

  it('partenaires fréquents sans lien ni rapport', () => {
    const replies = { MARTHE: [1, 1, 1, 1, 1, 1], PAUL: [1, 1, 1, 0, 0, 1], CLAIRE: [0, 0, 0, 0, 1, 1] };
    expect(codes(base({ scenes, replies })).filter(([c]) => c === 'unlinked-partners')).toEqual([
      ['unlinked-partners', 'warning', 'MARTHE et PAUL parlent ensemble dans 4 scènes, sans lien ni rapport noté.'],
    ]);
    expect(codes(base({ scenes, replies, steps: [step(0, 'PAUL', 'MARTHE', 'amour')] })).filter(([c]) => c === 'unlinked-partners')).toEqual([]);
  });

  it('un personnage qui ne parle plus dans le dernier tiers : l’acte où il disparaît', () => {
    const replies = { MARTHE: [1, 1, 1, 1, 1, 1], PAUL: [1, 1, 0, 0, 0, 0], CLAIRE: [0, 1, 1, 1, 0, 0] };
    expect(codes(base({ scenes, replies })).filter(([c]) => c === 'vanishes').map(([, , m]) => m)).toEqual([
      'PAUL ne parle plus après Acte I : un fil abandonné ?',
      'CLAIRE ne parle plus après Scène 4 : un fil abandonné ?',
    ]);
  });

  it('un rôle muet de la distribution que nulle didascalie ne nomme', () => {
    const input = base({ characters: ['MARTHE', 'PAUL', 'CLAIRE', 'LE MARIN', 'ROSE'], cast: ['LE MARIN', 'ROSE'], mentioned: new Set(['ROSE']) });
    expect(codes(input).filter(([c]) => c === 'silent-role')).toEqual([
      ['silent-role', 'warning', 'LE MARIN, de la distribution, ne parle jamais et aucune didascalie ne le nomme.'],
    ]);
  });
});

describe('stageMentions', () => {
  it('lit les noms dans les didascalies, pas dans les noms de réplique', () => {
    const text = '**ROSE :** Viens. *(Elle montre LE MARIN.)*\n\n*Entre paul.*\n\n**CLAIRE :** Non.';
    expect([...stageMentions([text], ['ROSE', 'LE MARIN', 'PAUL', 'CLAIRE', 'MARIN BLEU'])]).toEqual(['LE MARIN', 'PAUL']);
  });
});
