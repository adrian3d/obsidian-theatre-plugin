import { nameKey } from './cast';
import { LINK_KINDS, type FixedLink, type RelationStep } from './relations';

/**
 * Cohérence des personnages, signalée sans être imposée : la pièce peut vouloir ce qui paraît incohérent
 * (Œdipe épouse sa mère). `error` : impossible en l'état ; `warning` : à vérifier.
 */
export type Severity = 'error' | 'warning';
export type IssueDomain = 'kinship' | 'relations' | 'presence';

export interface Issue {
  domain:     IssueDomain;
  code:       string;
  severity:   Severity;
  message:    string;
  /** Personnages concernés, pour les retrouver dans leur fiche. */
  characters: string[];
  /** Où aller voir : un repère, une fiche. */
  at?:        { file: string; line: number | null };
  /** Correction proposée : écrire le lien réciproque dans la fiche de `to`. */
  fix?:       FixedLink;
}

export interface CoherenceInput {
  /** Personnages de la pièce, distribution d'abord. */
  characters: string[];
  /** Noms déclarés dans la distribution. */
  cast:       string[];
  scenes:     { title: string; act: string | null }[];
  /** Répliques de chaque personnage, scène par scène. */
  replies:    Record<string, number[]>;
  links:      FixedLink[];
  /** Rapports dans l'ordre de la pièce. */
  steps:      RelationStep[];
  /** Âge déclaré dans la fiche, par `nameKey`. */
  ages:       Record<string, number>;
  /** Fiche de chaque personnage, par `nameKey`. */
  sheets:     Record<string, string>;
  /** Personnages nommés dans une didascalie, par `nameKey`. */
  mentioned:  Set<string>;
}

/** Écart d'âge en dessous duquel un parent paraît bien jeune. */
const MIN_PARENT_GAP = 12;
/** Scènes partagées à partir desquelles deux personnages semblent liés. */
const FREQUENT_SCENES = 3;

const LINK_PHRASE: Record<string, string> = {
  parents: 'son propre parent', enfants: 'son propre enfant', conjoint: 'son propre conjoint',
  fratrie: 'son propre frère ou sa propre sœur', relations: 'lié à lui-même',
};

export function checkCoherence(input: CoherenceInput): Issue[] {
  return [...kinshipIssues(input), ...relationIssues(input), ...presenceIssues(input)];
}

// ---- Parenté ----

interface Kin {
  name:     (key: string) => string;
  parents:  Map<string, Set<string>>;
  siblings: [string, string][];
  spouses:  [string, string][];
  ancestors(key: string): Set<string>;
}

function kinOf(input: CoherenceInput): Kin {
  const display = new Map<string, string>();
  for (const n of [...input.characters, ...input.links.flatMap(l => [l.from, l.to])]) if (!display.has(nameKey(n))) display.set(nameKey(n), n);
  const parents = new Map<string, Set<string>>();
  const addParent = (child: string, parent: string) => {
    if (!parents.has(child)) parents.set(child, new Set());
    parents.get(child)!.add(parent);
  };
  const pairs = (kind: string) => {
    const seen = new Set<string>();
    return input.links.filter(l => l.kind === kind && nameKey(l.from) !== nameKey(l.to)).flatMap(l => {
      const pair = [nameKey(l.from), nameKey(l.to)].sort() as [string, string];
      const id = pair.join('\u0000');
      if (seen.has(id)) return [];
      seen.add(id);
      return [pair];
    });
  };
  for (const l of input.links) {
    if (nameKey(l.from) === nameKey(l.to)) continue;
    if (l.kind === 'parents') addParent(nameKey(l.from), nameKey(l.to));
    if (l.kind === 'enfants') addParent(nameKey(l.to), nameKey(l.from));
  }
  const ancestors = (key: string) => {
    const found = new Set<string>();
    const stack = [...(parents.get(key) ?? [])];
    while (stack.length) {
      const k = stack.pop()!;
      if (found.has(k)) continue;
      found.add(k);
      stack.push(...(parents.get(k) ?? []));
    }
    return found;
  };
  return { name: k => display.get(k) ?? k, parents, siblings: pairs('fratrie'), spouses: pairs('conjoint'), ancestors };
}

/** « parent », « grand-parent », « ancêtre » : la distance de `ancestor` à `key`. */
function lineage(kin: Kin, key: string, ancestor: string): 'parent' | 'grand-parent' | 'ancêtre' {
  if (kin.parents.get(key)?.has(ancestor)) return 'parent';
  for (const p of kin.parents.get(key) ?? []) if (kin.parents.get(p)?.has(ancestor)) return 'grand-parent';
  return 'ancêtre';
}

function kinshipIssues(input: CoherenceInput): Issue[] {
  const issues: Issue[] = [];
  const kin = kinOf(input);
  const sheet = (name: string) => input.sheets[nameKey(name)];
  const at = (name: string) => (sheet(name) ? { file: sheet(name), line: null } : undefined);
  const issue = (severity: Severity, code: string, message: string, characters: string[]) =>
    issues.push({ domain: 'kinship', code, severity, message, characters, at: at(characters[0]) });

  for (const l of input.links) {
    if (nameKey(l.from) === nameKey(l.to) && l.kind !== 'relations') {
      issue('error', 'kin-self', `${l.from} est déclaré ${LINK_PHRASE[l.kind] ?? l.kind}.`, [l.from]);
    }
  }

  const cycles = new Set<string>();
  for (const key of kin.parents.keys()) {
    if (!kin.ancestors(key).has(key)) continue;
    const members = [...kin.ancestors(key)].filter(k => kin.ancestors(k).has(key)).sort();
    const id = members.join('\u0000');
    if (cycles.has(id)) continue;
    cycles.add(id);
    const names = members.map(kin.name);
    issue('error', 'kin-cycle', names.length === 2
      ? `${names[0]} et ${names[1]} sont chacun le parent de l’autre.`
      : `${names.join(', ')} sont chacun l’ancêtre des autres : la filiation tourne en rond.`, names);
  }

  for (const [a, b] of kin.siblings) {
    for (const [x, y] of [[a, b], [b, a]]) {
      if (!kin.ancestors(x).has(y)) continue;
      const role = lineage(kin, x, y);
      issue('error', 'kin-sibling-ancestor',
        `${kin.name(x)} est à la fois ${role === 'parent' ? 'enfant' : role === 'grand-parent' ? 'petit-enfant' : 'descendant'} et frère ou sœur de ${kin.name(y)}.`,
        [kin.name(x), kin.name(y)]);
    }
  }

  for (const [a, b] of kin.spouses) {
    const related = kin.ancestors(a).has(b) ? lineage(kin, a, b) : kin.ancestors(b).has(a) ? lineage(kin, b, a) : null;
    const siblings = kin.siblings.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
    if (!related && !siblings) continue;
    const what = siblings ? 'frère et sœur' : `liés de ${related} à enfant`;
    issue('warning', 'kin-spouse-family', `${kin.name(a)} et ${kin.name(b)} sont conjoints et ${what} : à vérifier.`, [kin.name(a), kin.name(b)]);
  }

  for (const [child, parents] of kin.parents) {
    if (parents.size > 2) {
      issue('warning', 'kin-many-parents', `${kin.name(child)} a ${parents.size} parents : ${[...parents].map(kin.name).join(', ')}.`, [kin.name(child)]);
    }
    for (const parent of parents) {
      const [ca, pa] = [input.ages[child], input.ages[parent]];
      if (ca === undefined || pa === undefined) continue;
      if (pa <= ca) {
        issue('error', 'kin-age', `${kin.name(parent)} (${pa} ans) n’est pas plus âgé que son enfant ${kin.name(child)} (${ca} ans).`, [kin.name(parent), kin.name(child)]);
      } else if (pa - ca < MIN_PARENT_GAP) {
        issue('warning', 'kin-age-gap', `${kin.name(parent)} (${pa} ans) n’a que ${pa - ca} ans de plus que son enfant ${kin.name(child)} (${ca} ans).`, [kin.name(parent), kin.name(child)]);
      }
    }
  }
  return issues;
}

// ---- Liens et rapports ----

/** Scènes où parlent les deux personnages, entre `from` et `to` compris. */
function sharedScenes(input: CoherenceInput, a: string, b: string, from = 0, to = Infinity): number[] {
  const byKey = new Map(Object.entries(input.replies).map(([n, r]) => [nameKey(n), r]));
  const ra = byKey.get(nameKey(a)) ?? [];
  const rb = byKey.get(nameKey(b)) ?? [];
  return ra.flatMap((n, i) => (i >= from && i <= to && n > 0 && (rb[i] ?? 0) > 0 ? [i] : []));
}

const pairId = (a: string, b: string) => [nameKey(a), nameKey(b)].sort().join('\u0000');

function relationIssues(input: CoherenceInput): Issue[] {
  const issues: Issue[] = [];
  const sheet = (name: string) => input.sheets[nameKey(name)];

  // Lien écrit dans une seule fiche : la fiche de l'autre ne le dit pas.
  const declared = new Set(input.links.map(l => `${nameKey(l.from)}\u0000${l.kind}\u0000${nameKey(l.to)}`));
  const reported = new Set<string>();
  for (const l of input.links) {
    const inverse = LINK_KINDS[l.kind]?.inverse;
    if (!inverse || nameKey(l.from) === nameKey(l.to)) continue;
    if (declared.has(`${nameKey(l.to)}\u0000${inverse}\u0000${nameKey(l.from)}`)) continue;
    const id = `${nameKey(l.from)}\u0000${l.kind}\u0000${nameKey(l.to)}`;
    if (reported.has(id)) continue;
    reported.add(id);
    issues.push({
      domain: 'relations', code: 'one-way', severity: 'warning',
      message: `La fiche de ${l.from} le dit (${LINK_KINDS[l.kind].label.toLowerCase()} : ${l.to}), celle de ${l.to} ne le dit pas.`,
      characters: [l.to, l.from],
      at: sheet(l.to) ? { file: sheet(l.to), line: null } : undefined,
      fix: { from: l.to, kind: inverse, to: l.from },
    });
  }

  // Rapport ou « lié à » entre deux personnages qui ne se croisent jamais.
  const pairs = new Map<string, [string, string]>();
  for (const s of input.steps) pairs.set(pairId(s.from, s.to), [s.from, s.to]);
  for (const l of input.links) if (l.kind === 'relations') pairs.set(pairId(l.from, l.to), [l.from, l.to]);
  const speaks = (n: string) => (input.replies[input.characters.find(c => nameKey(c) === nameKey(n)) ?? n] ?? []).some(r => r > 0);
  for (const [a, b] of pairs.values()) {
    if (nameKey(a) === nameKey(b) || !speaks(a) || !speaks(b) || sharedScenes(input, a, b).length) continue;
    issues.push({
      domain: 'relations', code: 'never-met', severity: 'warning',
      message: `${a} et ${b} ont un rapport noté mais ne parlent jamais dans la même scène : il n’est pas joué.`,
      characters: [a, b],
    });
  }

  // Repère qui cite un personnage muet dans sa scène.
  for (const s of input.steps) {
    if (!s.absent?.length) continue;
    issues.push({
      domain: 'relations', code: 'absent', severity: 'warning',
      message: `${s.sceneTitle} : le rapport ${s.from} ${s.mutual ? '↔' : '→'} ${s.to} (${s.nature}) est noté, mais ${s.absent.join(' et ')} ne parle${s.absent.length > 1 ? 'nt' : ''} pas dans cette scène.`,
      characters: [s.from, s.to],
      at: { file: s.file, line: s.line },
    });
  }

  // Bascule sans rencontre, et deux rapports différents dans la même scène.
  const lastOf = new Map<string, RelationStep>();
  const inScene = new Map<string, RelationStep[]>();
  for (const s of input.steps) {
    const directions = s.mutual ? [[s.from, s.to], [s.to, s.from]] : [[s.from, s.to]];
    for (const [x, y] of directions) {
      const dir = `${nameKey(x)}\u0000${nameKey(y)}`;
      const previous = lastOf.get(dir);
      if (previous && previous.nature.toLocaleLowerCase('fr') !== s.nature.toLocaleLowerCase('fr') && previous.scene < s.scene
        && !s.absent?.length && s.scene >= 0 && !sharedScenes(input, x, y, previous.scene + 1, s.scene).length) {
        issues.push({
          domain: 'relations', code: 'unmet-switch', severity: 'warning',
          message: `${s.sceneTitle} : le rapport de ${x} envers ${y} passe de « ${previous.nature} » à « ${s.nature} » sans qu’ils se soient croisés depuis ${previous.scene < 0 ? 'le lever du rideau' : previous.sceneTitle}.`,
          characters: [x, y],
          at: { file: s.file, line: s.line },
        });
      }
      lastOf.set(dir, s);
      if (s.scene >= 0) {
        const key = `${s.scene}\u0000${dir}`;
        inScene.set(key, [...(inScene.get(key) ?? []), s]);
      }
    }
  }
  const contradictions = new Set<string>();
  for (const [key, steps] of inScene) {
    const natures = [...new Set(steps.map(s => s.nature))];
    if (natures.length < 2) continue;
    const [, x, y] = key.split('\u0000');
    const id = `${steps[0].scene}\u0000${[x, y].sort().join('\u0000')}\u0000${natures.join('\u0000')}`;
    if (contradictions.has(id)) continue;
    contradictions.add(id);
    const first = steps[0];
    const [from, to] = nameKey(first.from) === x ? [first.from, first.to] : [first.to, first.from];
    issues.push({
      domain: 'relations', code: 'same-scene', severity: 'warning',
      message: `${first.sceneTitle} : deux rapports de ${from} envers ${to} dans la même scène (${natures.map(n => `« ${n} »`).join(' puis ')}) ; seul le dernier compte ensuite.`,
      characters: [from, to],
      at: { file: steps[steps.length - 1].file, line: steps[steps.length - 1].line },
    });
  }
  return issues;
}

// ---- Présence ----

function presenceIssues(input: CoherenceInput): Issue[] {
  const issues: Issue[] = [];
  const total = input.scenes.length;
  const present = (name: string) => (input.replies[name] ?? []).flatMap((n, i) => (n > 0 ? [i] : []));

  // Partenaires fréquents sans lien ni rapport.
  const related = new Set([...input.links.map(l => pairId(l.from, l.to)), ...input.steps.map(s => pairId(s.from, s.to))]);
  const names = input.characters;
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const [a, b] = [names[i], names[j]];
      if (related.has(pairId(a, b))) continue;
      const shared = sharedScenes(input, a, b).length;
      if (shared < FREQUENT_SCENES || shared * 2 < Math.min(present(a).length, present(b).length)) continue;
      issues.push({
        domain: 'presence', code: 'unlinked-partners', severity: 'warning',
        message: `${a} et ${b} parlent ensemble dans ${shared} scènes, sans lien ni rapport noté.`,
        characters: [a, b],
      });
    }
  }

  // Personnage qui disparaît avant le dernier tiers de la pièce.
  const lastActs = input.scenes.map(s => s.act);
  for (const name of names) {
    const scenes = present(name);
    if (scenes.length < 2 || total < 4) continue;
    const last = scenes[scenes.length - 1];
    if (last >= total - Math.ceil(total / 3)) continue;
    const act = input.scenes[last].act;
    const where = act && act !== lastActs[total - 1] ? act : input.scenes[last].title;
    issues.push({
      domain: 'presence', code: 'vanishes', severity: 'warning',
      message: `${name} ne parle plus après ${where} : un fil abandonné ?`,
      characters: [name],
    });
  }

  // Rôle muet déclaré, jamais nommé.
  for (const name of input.cast) {
    const row = input.characters.find(c => nameKey(c) === nameKey(name)) ?? name;
    if (present(row).length || input.mentioned.has(nameKey(name))) continue;
    issues.push({
      domain: 'presence', code: 'silent-role', severity: 'warning',
      message: `${name}, de la distribution, ne parle jamais et aucune didascalie ne le nomme.`,
      characters: [name],
    });
  }
  return issues;
}

/** Personnages nommés dans les didascalies (sur leur ligne ou dans une réplique), sans casse, en mot entier. */
export function stageMentions(contents: string[], names: string[]): Set<string> {
  // Les noms de réplique `**NOM :**` ne sont pas des didascalies.
  const stages = contents.flatMap(c => c.replace(/\*\*[^*\n]*\*\*/g, ' ').match(/\*[^*\n]+\*/g) ?? []).join('\n');
  const found = new Set<string>();
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^\\p{L}])${escaped}(?![\\p{L}])`, 'iu').test(stages)) found.add(nameKey(name));
  }
  return found;
}
