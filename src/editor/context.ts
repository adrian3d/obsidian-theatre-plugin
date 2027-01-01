import { editorInfoField, type App, type TFile } from 'obsidian';
import type { EditorState, Text } from '@codemirror/state';
import { CHARACTER_RE, classifyLine, continuesReplique, frontmatterLineCount, type LineKind } from '../parser';
import { resolvePlay } from '../assembler';

export type EditorLineKind = LineKind | 'frontmatter';

// Une suite de réplique se détermine depuis le début du paragraphe ; borne la remontée.
const MAX_LOOKBACK = 200;

interface CachedTheatreResult {
  revision: number;
  result: boolean;
}

interface CachedContentResult extends CachedTheatreResult {
  app: App;
  content: string;
  filePath: string;
}

// Text est immuable dans CodeMirror : une nouvelle édition produit un nouvel objet.
const frontmatterEnds = new WeakMap<Text, number>();
const theatreDocs = new WeakMap<App, WeakMap<Text, Map<string, CachedTheatreResult>>>();
let cachedContent: CachedContentResult | null = null;
let contextRevision = 0;

/** Invalide les résultats qui dépendent de la structure ou des métadonnées du coffre. */
export function invalidateEditorContextCache(): void {
  contextRevision++;
  cachedContent = null;
}

/** Numéro (1-based) de la dernière ligne du frontmatter, 0 s'il n'y en a pas. */
export function frontmatterEnd(doc: Text): number {
  const cached = frontmatterEnds.get(doc);
  if (cached !== undefined) return cached;

  let end = 0;
  if (doc.lines >= 2 && doc.line(1).text.trim() === '---') {
    for (let n = 2; n <= doc.lines; n++) {
      const t = doc.line(n).text.trim();
      if (t === '---' || t === '...') {
        end = n;
        break;
      }
    }
  }
  frontmatterEnds.set(doc, end);
  return end;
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

function computeTheatreContent(app: App, content: string, file: TFile | null): boolean {
  const lines = content.split('\n');
  const fm = frontmatterLineCount(lines);
  let replies = 0;
  for (let n = 0; n < lines.length; n++) {
    const text = lines[n];
    if (n < fm) {
      if (/^personnages\s*:/.test(text)) return true;
    } else if (CHARACTER_RE.test(text.trim()) && ++replies >= 2) {
      return true;
    }
  }
  return file ? resolvePlay(app, file).indexed : false;
}

/** Détection d'un document de théâtre à partir de son texte et, si besoin, de sa place dans une pièce. */
export function isTheatreContent(app: App, content: string, file: TFile | null = null): boolean {
  const filePath = file?.path ?? '';
  if (cachedContent?.app === app
    && cachedContent.content === content
    && cachedContent.filePath === filePath
    && cachedContent.revision === contextRevision) return cachedContent.result;

  const result = computeTheatreContent(app, content, file);
  cachedContent = { app, content, filePath, revision: contextRevision, result };
  return result;
}

/**
 * Les comportements d'écriture (Entrée, guillemets, vérifications) ne s'appliquent qu’aux
 * documents de théâtre (`isTheatreContent`), pour ne pas gêner une note ordinaire qui contient un « **Note :** ».
 */
export function isTheatreDoc(app: App, state: EditorState): boolean {
  const file = state.field(editorInfoField, false)?.file ?? null;
  const filePath = file?.path ?? '';
  let byDocument = theatreDocs.get(app);
  if (!byDocument) {
    byDocument = new WeakMap();
    theatreDocs.set(app, byDocument);
  }
  let byFile = byDocument.get(state.doc);
  if (!byFile) {
    byFile = new Map();
    byDocument.set(state.doc, byFile);
  }

  const cached = byFile.get(filePath);
  if (cached?.revision === contextRevision) return cached.result;
  const result = isTheatreContent(app, state.doc.toString(), file);
  byFile.set(filePath, { revision: contextRevision, result });
  return result;
}
