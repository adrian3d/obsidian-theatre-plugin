import type { LineContext, ReaderLine } from './reader-line-types';

export type { LineContext } from './reader-line-types';

/** Contrat minimal d’une portion à associer ; le DOM reste hors de ce module. */
export interface MatchSegment {
  text: string;
  context: LineContext;
  line: ReaderLine | null;
}

/** Contexte Markdown, pour ne jamais confondre une citation ou une liste avec du texte libre. */
function contextOf(value: string): LineContext {
  if (/^(?: {4}|\t)/.test(value)) return 'code';
  if (/^\s{0,3}#{1,6}\s+/.test(value)) return 'heading';
  if (/^\s*>/.test(value)) return 'quote';
  const list = value.match(/^(\s*)(?:[-+*]|\d+[.)])\s+/);
  if (list) return `list:${list[1].replace(/\t/g, '  ').length >= 2 ? 1 : 0}`;
  return 'text';
}

/** Contextes du source complet, avant que les notes ne soient retirées du rendu. */
export function sourceLineContexts(text: string): LineContext[] {
  const contexts: LineContext[] = [];
  let fence: { marker: string; length: number } | null = null;
  let inQuote = false;
  for (const raw of text.split(/\r\n|\n|\r/)) {
    if (fence) {
      contexts.push('code');
      const close = raw.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
      if (close && close[1][0] === fence.marker && close[1].length >= fence.length) fence = null;
      continue;
    }
    // Seuls les espaces comptent pour l’indentation d’un délimiteur ; une tabulation
    // est traitée comme du code indenté, jamais comme une ouverture ambiguë.
    const opening = raw.match(/^ {0,3}(`{3,}|~{3,})/);
    if (opening) {
      fence = { marker: opening[1][0], length: opening[1].length };
      contexts.push('code');
      continue;
    }
    if (/^(?: {4}|\t)/.test(raw)) {
      contexts.push('code');
      continue;
    }
    if (/^\s*>/.test(raw)) {
      inQuote = true;
      contexts.push('quote');
      continue;
    }
    if (!raw.trim()) {
      inQuote = false;
      contexts.push(contextOf(raw));
      continue;
    }
    // Une continuation paresseuse d’une citation reste dans ce contexte.
    contexts.push(inQuote ? 'quote' : contextOf(raw));
  }
  return contexts;
}

/** Texte comparable : la syntaxe Markdown disparaît, mais le contexte reste significatif. */
function normalized(value: string, context?: LineContext): string {
  const kind = context ?? contextOf(value);
  const text = value
    .replace(/%%[\s\S]*?%%/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_match, target: string, label?: string) => label || target)
    .replace(/^\s{0,3}#{1,6}\s+/, '')
    .replace(/^\s*(?:>\s?)+/, '')
    .replace(/^\s*(?:[-+*]|\d+[.)])\s+/, '')
    .replace(/[*_`~]/g, '');
  const content = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return `${kind}:${content}`;
}

/**
 * Relie les portions rendues aux lignes sources sans deviner.
 * Si la séquence complète correspond, elle fait foi ; sinon la couverture doit
 * être complète, ordonnée et non ambiguë. Toute ambiguïté reste sans bouton.
 */
export function matchLines<T extends MatchSegment>(segments: T[], lines: ReaderLine[]): void {
  const available = lines
    .map(line => ({ line, key: normalized(line.text, line.context) }))
    .filter(entry => !entry.key.endsWith(':'));
  const keys = segments.map(segment => normalized(segment.text, segment.context));

  if (segments.length === available.length && keys.every((key, i) => key === available[i].key)) {
    segments.forEach((segment, i) => { segment.line = available[i].line; });
    return;
  }

  const sourceCounts = new Map<string, ReaderLine[]>();
  for (const entry of available) {
    const candidates = sourceCounts.get(entry.key) ?? [];
    candidates.push(entry.line);
    sourceCounts.set(entry.key, candidates);
  }
  const segmentCounts = new Map<string, number>();
  for (const key of keys) segmentCounts.set(key, (segmentCounts.get(key) ?? 0) + 1);

  const ignored = (key: string) => {
    const kind = key.slice(0, key.indexOf(':'));
    return kind === 'code' || kind === 'quote' || kind === 'list' && !key.startsWith('list:0:');
  };
  const assignments = new Map<T, { line: ReaderLine; index: number }>();
  const assigned = new Set<ReaderLine>();
  let previous = -1;
  for (let i = 0; i < segments.length; i++) {
    const key = keys[i];
    const candidates = sourceCounts.get(key) ?? [];
    if (candidates.length !== 1 || segmentCounts.get(key) !== 1) return;
    const line = candidates[0];
    const index = available.findIndex(entry => entry.line === line);
    if (index <= previous) return;
    assignments.set(segments[i], { line, index });
    assigned.add(line);
    previous = index;
  }
  if (available.some(entry => !assigned.has(entry.line) && !ignored(entry.key))) return;
  for (const [segment, assignment] of assignments) segment.line = assignment.line;
}
