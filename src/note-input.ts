/** Types d’encadrés reconnus comme notes de l’auteur. */
export const NOTE_CALLOUTS = [
  { kind: 'note', label: 'note de l’auteur' },
  { kind: 'todo', label: 'à faire' },
  { kind: 'question', label: 'question' },
  { kind: 'warning', label: 'attention' },
  { kind: 'idea', label: 'idée' },
] as const;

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
