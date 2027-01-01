import { nameKey } from './cast';
import { stageMentions } from './coherence';
import { stripNotes } from './notes';
import { parseDocument } from './parser';
import type { PresenceRow, SceneText } from './presence';
import type { CharacterStats } from './stats';
import type { Block } from './types';

export const CASTING_PAGE = 'Répartition des rôles';

/** Comédien de chaque rôle, par `nameKey` du rôle. */
export type Casting = Map<string, string>;

/** `together` : les deux rôles se donnent la réplique ; `quick-change` : l'un quitte la scène avant que l'autre parle ; `mention` : l'un n'est que nommé dans une didascalie. */
export type CastingIssueKind = 'together' | 'quick-change' | 'mention';

export interface CastingIssue {
  kind:  CastingIssueKind;
  actor: string;
  roles: [string, string];
  scene: number;
}

export interface ActorCell {
  replies: number;
  roles:   string[];
  issue:   CastingIssueKind | null;
}

export interface ActorRow {
  actor:   string;
  roles:   string[];
  replies: number;
  words:   number;
  /** Scènes où l'un de ses rôles parle. */
  scenes:  number;
  cells:   ActorCell[];
}

export interface CastingAnalysis {
  actors:     ActorRow[];
  unassigned: string[];
  /** Rôles de la page qui ne sont plus dans la pièce. */
  unknown:    string[];
  issues:     CastingIssue[];
}

const SEVERITY: Record<CastingIssueKind, number> = { together: 3, 'quick-change': 2, mention: 1 };

/** Les noms de personnage s'écrivent en capitales : les autres propriétés de la page (tags…) ne sont pas des rôles. */
export function isRoleKey(key: string): boolean {
  return /\p{Lu}/u.test(key) && key === key.toLocaleUpperCase('fr-FR');
}

export function readCasting(frontmatter: Record<string, unknown> | null | undefined): Casting {
  const casting: Casting = new Map();
  for (const [key, value] of Object.entries(frontmatter ?? {})) {
    if (isRoleKey(key) && typeof value === 'string' && value.trim()) casting.set(nameKey(key), value.trim().replace(/\s+/g, ' '));
  }
  return casting;
}

export function castingPageMarkdown(): string {
  return [
    `# ${CASTING_PAGE}`, '',
    'Une propriété par rôle, le nom du personnage en capitales, et le comédien qui le joue.',
    'L’onglet « Répartition des rôles » signale le comédien attendu deux fois en scène.',
    'Une copie de cette page (« Répartition des rôles 2 »…) est une autre hypothèse.', '',
  ].join('\n');
}

/** Interlocuteurs de la scène dans l'ordre de leurs répliques, par `nameKey`. */
export function sceneTurns(content: string): string[] {
  return sceneTurnsFromBlocks(parseDocument(stripNotes(content)));
}

/** Variante pour les requêtes qui partagent déjà les blocs d'une scène. */
export function sceneTurnsFromBlocks(blocks: Block[]): string[] {
  return blocks
    .filter(b => b.type === 'character' && b.character)
    .map(b => nameKey(b.character!));
}

/**
 * `a` entre en scène avant `b`. Un comédien ne change pas de costume entre deux répliques qui se suivent :
 * il faut au moins la réplique d'un autre entre la dernière de `a` et la première de `b`.
 */
function pairIssue(turns: string[], a: string, b: string, speaking: Set<string>): CastingIssueKind {
  if (!speaking.has(a) || !speaking.has(b)) return 'mention';
  return turns.indexOf(b) <= turns.lastIndexOf(a) + 1 ? 'together' : 'quick-change';
}

/**
 * Ce que la répartition demande à chaque comédien : ses rôles, ses répliques et ses mots, scène par scène,
 * et les scènes où deux de ses rôles sont présents. Un rôle est présent s'il parle, ou s'il est nommé dans
 * une didascalie de la scène (un rôle muet). Comédiens du plus chargé au plus léger.
 */
export function analyseCasting(scenes: SceneText[], rows: PresenceRow[], casting: Casting, parsedScenes?: readonly (Block[] | undefined)[]): CastingAnalysis {
  const byActor = new Map<string, PresenceRow[]>();
  for (const row of rows) {
    const actor = casting.get(nameKey(row.name));
    if (actor) byActor.set(actor, [...(byActor.get(actor) ?? []), row]);
  }

  const multiRoles = [...byActor.values()].filter(r => r.length > 1).flat().map(r => r.name);
  const perScene = scenes.map((s, i) => {
    const blocks = parsedScenes?.[i];
    return {
      turns:     blocks !== undefined ? sceneTurnsFromBlocks(blocks) : sceneTurns(s.content),
      mentioned: multiRoles.length ? stageMentions([s.content], multiRoles) : new Set<string>(),
    };
  });

  const issues: CastingIssue[] = [];
  const actors: ActorRow[] = [...byActor].map(([actor, roles]) => {
    const cells = scenes.map((_, i): ActorCell => {
      const { turns, mentioned } = perScene[i];
      const speaking = new Set(roles.filter(r => r.replies[i] > 0).map(r => nameKey(r.name)));
      const entry    = (r: PresenceRow) => (speaking.has(nameKey(r.name)) ? turns.indexOf(nameKey(r.name)) : turns.length);
      const present  = roles
        .filter(r => speaking.has(nameKey(r.name)) || mentioned.has(nameKey(r.name)))
        .sort((a, b) => entry(a) - entry(b));
      let issue: CastingIssueKind | null = null;
      for (let x = 0; x < present.length; x++) {
        for (let y = x + 1; y < present.length; y++) {
          const [a, b] = [present[x], present[y]];
          const kind = pairIssue(turns, nameKey(a.name), nameKey(b.name), speaking);
          issues.push({ kind, actor, roles: [a.name, b.name], scene: i });
          if (!issue || SEVERITY[kind] > SEVERITY[issue]) issue = kind;
        }
      }
      return { replies: roles.reduce((n, r) => n + r.replies[i], 0), roles: present.map(r => r.name), issue };
    });
    return {
      actor,
      roles:   roles.map(r => r.name),
      replies: roles.reduce((n, r) => n + r.total, 0),
      words:   roles.reduce((n, r) => n + r.words.reduce((a, w) => a + w, 0), 0),
      scenes:  cells.filter(c => c.replies > 0).length,
      cells,
    };
  });

  const known = new Set(rows.map(r => nameKey(r.name)));
  return {
    actors:     actors.sort((a, b) => b.words - a.words || a.actor.localeCompare(b.actor, 'fr')),
    unassigned: rows.filter(r => !casting.has(nameKey(r.name))).map(r => r.name),
    unknown:    [...casting.keys()].filter(key => !known.has(key)),
    issues:     issues.sort((a, b) => a.scene - b.scene || SEVERITY[b.kind] - SEVERITY[a.kind]),
  };
}

export interface ActorTotal {
  actor:   string | null;
  roles:   string[];
  replies: number;
  words:   number;
}

/** Répliques et mots de chaque comédien, du plus chargé au plus léger ; les rôles sans comédien à la fin. */
export function actorTotals(stats: Iterable<[string, CharacterStats]>, casting: Casting): ActorTotal[] {
  const byActor = new Map<string | null, ActorTotal>();
  for (const [name, s] of stats) {
    const actor = casting.get(nameKey(name)) ?? null;
    const total = byActor.get(actor) ?? { actor, roles: [], replies: 0, words: 0 };
    byActor.set(actor, { ...total, roles: [...total.roles, name], replies: total.replies + s.replies, words: total.words + s.words });
  }
  return [...byActor.values()].sort((a, b) =>
    Number(a.actor === null) - Number(b.actor === null) || b.words - a.words || (a.actor ?? '').localeCompare(b.actor ?? '', 'fr'));
}

export function issueMessage(issue: CastingIssue): string {
  const { actor, roles: [a, b] } = issue;
  switch (issue.kind) {
    case 'together':     return `${actor} joue ${a} et ${b}, qui se donnent la réplique.`;
    case 'quick-change': return `${actor} quitte ${a} pour ${b} au cours de la scène : changement rapide.`;
    case 'mention':      return `${actor} joue ${a}, et ${b} est nommé dans une didascalie de la scène : y paraît-il ?`;
  }
}
