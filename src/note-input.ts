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
}

const CALLOUT_RE = /^(\s*>\s*)(\[!?[a-zA-Z]*)$/;

/**
 * Saisie d’un encadré au début de ligne, avant sa fermeture.
 * Le rapport et les notes partagent ce déclencheur : un seul suggest les propose.
 */
export function calloutInputAt(before: string): CalloutInput | null {
  const match = before.match(CALLOUT_RE);
  if (!match) return null;
  const query = match[2].replace(/^\[!?/, '').toLowerCase();
  const kinds = ['rapport', ...NOTE_CALLOUTS.map(note => note.kind)];
  if (!kinds.some(kind => kind.startsWith(query))) return null;
  return { stage: 'callout', start: match[1].length, query };
}
