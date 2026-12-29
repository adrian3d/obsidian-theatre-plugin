/** Types d’encadrés reconnus comme notes de l’auteur. */
export const NOTE_CALLOUTS = [
  { kind: 'note', label: 'note de l’auteur', selectionLabel: 'Note', color: 'var(--color-blue)' },
  { kind: 'todo', label: 'à faire', selectionLabel: 'À faire', color: 'var(--color-green)' },
  { kind: 'question', label: 'question', selectionLabel: 'Question', color: 'var(--color-orange)' },
  { kind: 'warning', label: 'attention', selectionLabel: 'Attention', color: 'var(--color-red)' },
  { kind: 'idea', label: 'idée', selectionLabel: 'Idée', color: 'var(--color-purple)' },
] as const;

/** Libellé lisible d’un type, sans exposer la syntaxe Markdown dans le sélecteur. */
export function noteTypeLabel(kind: string): string {
  return NOTE_CALLOUTS.find(note => note.kind === kind)?.selectionLabel ?? kind;
}

/** Couleur commune aux sélecteurs et au panneau des notes. */
export function noteTypeColor(kind: string): string {
  return NOTE_CALLOUTS.find(note => note.kind === kind)?.color ?? 'var(--text-normal)';
}

export interface CalloutInput {
  stage: 'callout';
  start: number;
  query: string;
  /** `>` seul : la sélection réécrit aussi l’espace après le chevron. */
  bare?: boolean;
}

const CALLOUT_RE = /^(\s*>\s*)(\[!?[a-zA-Z]*)$/;
const EMPTY_CALLOUT_RE = /^(\s*>)\s*$/;

/**
 * Saisie d’un encadré au début de ligne. `>` seul sur une ligne vide signale un encadré à créer ;
 * `> [` et ses prolongements complètent un type déjà commencé. Le rapport et les notes partagent
 * ce déclencheur : un seul suggest les propose.
 */
export function calloutInputAt(before: string, after = ''): CalloutInput | null {
  const empty = before.match(EMPTY_CALLOUT_RE);
  if (empty && after.trim() === '') {
    return { stage: 'callout', start: empty[1].length, query: '', bare: true };
  }

  const match = before.match(CALLOUT_RE);
  if (!match) return null;
  const query = match[2].replace(/^\[!?/, '').toLowerCase();
  const kinds = ['rapport', ...NOTE_CALLOUTS.map(note => note.kind)];
  if (!kinds.some(kind => kind.startsWith(query))) return null;
  return { stage: 'callout', start: match[1].length, query };
}
