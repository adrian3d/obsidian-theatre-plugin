import { editorInfoField, type App } from 'obsidian';
import type { EditorState, Text } from '@codemirror/state';
import { CHARACTER_RE, classifyLine, continuesReplique, type LineKind } from '../parser';
import { resolvePlay } from '../assembler';

export type EditorLineKind = LineKind | 'frontmatter';

// Une suite de réplique se détermine depuis le début du paragraphe ; borne la remontée.
const MAX_LOOKBACK = 200;

/** Numéro (1-based) de la dernière ligne du frontmatter, 0 s'il n'y en a pas. */
export function frontmatterEnd(doc: Text): number {
  if (doc.lines < 2 || doc.line(1).text.trim() !== '---') return 0;
  for (let n = 2; n <= doc.lines; n++) {
    const t = doc.line(n).text.trim();
    if (t === '---' || t === '...') return n;
  }
  return 0;
}

export function lineKinds(doc: Text, first: number, last: number): EditorLineKind[] {
  const fm = frontmatterEnd(doc);
  let start = first;
  while (start > fm + 1 && first - start < MAX_LOOKBACK && doc.line(start - 1).text.trim() !== '') start--;

  const kinds: EditorLineKind[] = [];
  let inReplique = false;
  for (let n = start; n <= last; n++) {
    if (n <= fm) {
      if (n >= first) kinds.push('frontmatter');
      continue;
    }
    const kind = classifyLine(doc.line(n).text, inReplique);
    inReplique = continuesReplique(kind, inReplique);
    if (n >= first) kinds.push(kind);
  }
  return kinds;
}

/**
 * Les comportements d'écriture (Entrée, guillemets, vérifications) ne s'appliquent qu'aux
 * documents de théâtre, pour ne pas gêner une note ordinaire qui contient un « **Note :** ».
 */
export function isTheatreDoc(app: App, state: EditorState): boolean {
  const { doc } = state;
  const fm = frontmatterEnd(doc);
  let n = 0, replies = 0;
  for (const text of doc.iterLines()) {
    n++;
    if (n <= fm) {
      if (/^personnages\s*:/.test(text)) return true;
    } else if (CHARACTER_RE.test(text.trim()) && ++replies >= 2) {
      return true;
    }
  }
  const file = state.field(editorInfoField, false)?.file;
  return file ? resolvePlay(app, file).indexed : false;
}
