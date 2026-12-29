import { NOTE_CALLOUTS } from './note-input';

/**
 * Notes de l'auteur dans le texte de la pièce, jamais exportées : commentaires Obsidian `%% … %%`
 * (sur une ligne, dans une réplique ou sur plusieurs lignes) et encadrés `> [!note]`, `> [!todo]`…
 */

export type NoteKind = 'comment' | string;

export interface Note {
  /** Ligne où la note commence (0 = première ligne du texte reçu). */
  line: number;
  /** `comment` pour `%% … %%`, sinon le type de l'encadré (`note`, `todo`, `question`…). */
  kind: NoteKind;
  text: string;
}

const CALLOUT_RE   = /^\s*>\s*\[!([\w-]+)\][+-]?\s*(.*)$/;
const LINE_NOTE_RE = /^(\s*>\s*\[!([\w-]+)\][+-]?[ \t]*)(.*)$/i;
const QUOTE_RE     = /^\s*>\s?(.*)$/;
const MARK         = '%%';

/** Les types personnalisés sont acceptés, mais les rapports gardent leur syntaxe propre. */
export function isLineNoteKind(kind: string): boolean {
  if (kind === 'comment' || kind === 'rapport') return false;
  return NOTE_CALLOUTS.some(note => note.kind === kind) || /^[a-z][\w-]*$/.test(kind);
}

function normalizeNoteKind(value: string): string {
  const match = value.trim().match(/^(?:\[!([a-z][\w-]*)\]|([a-z][\w-]*))$/i);
  const kind = (match?.[1] ?? match?.[2])?.toLowerCase() ?? '';
  if (!isLineNoteKind(kind)) throw new Error('Le type de note doit être de la forme [!note].');
  return kind;
}

interface ScannedLine {
  /** Texte hors commentaires. */
  kept: string;
  /** Morceaux de commentaire de la ligne, avec un drapeau « ce morceau ouvre un commentaire ». */
  comments: { text: string; opens: boolean }[];
  touched: boolean;
}

/** Découpe une ligne entre texte et commentaires ; `inComment` dit si un commentaire est ouvert au début. */
function scanLine(line: string, inComment: boolean): { scanned: ScannedLine; inComment: boolean } {
  const scanned: ScannedLine = { kept: '', comments: [], touched: inComment };
  let rest = line;
  let open = inComment;
  let opens = false;
  while (rest.length > 0) {
    const i = rest.indexOf(MARK);
    if (open) {
      scanned.comments.push({ text: i < 0 ? rest : rest.slice(0, i), opens });
      opens = false;
      if (i < 0) break;
      rest = rest.slice(i + MARK.length);
      open = false;
      continue;
    }
    if (i < 0) { scanned.kept += rest; break; }
    scanned.kept += rest.slice(0, i);
    rest = rest.slice(i + MARK.length);
    open = true;
    opens = true;
    scanned.touched = true;
  }
  if (open && rest.length === 0 && opens) scanned.comments.push({ text: '', opens: true });
  return { scanned, inComment: open };
}

export interface StrippedNoteLine {
  /** Texte conservé, sans le commentaire ou l’encadré. */
  text: string;
  /** Ligne d’origine dans le texte reçu (0 = première ligne). */
  line: number;
}

export interface StrippedNotes {
  text: string;
  lines: StrippedNoteLine[];
}

interface TextLine { text: string; eol: string }
interface OutputNoteLine extends StrippedNoteLine { eol: string }

function textLines(text: string): TextLine[] {
  const lines: TextLine[] = [];
  const separators = /\r\n|\n|\r/g;
  let start = 0;
  let match: RegExpExecArray | null;
  while ((match = separators.exec(text)) !== null) {
    lines.push({ text: text.slice(start, match.index), eol: match[0] });
    start = match.index + match[0].length;
  }
  lines.push({ text: text.slice(start), eol: '' });
  return lines;
}

/** Conserve les deux espaces d’un hard break, tout en retirant les autres espaces de fin. */
function trimNoteEnd(value: string): string {
  const trailing = value.match(/[ \t]*$/)?.[0] ?? '';
  return trailing.length >= 2 ? value : value.trimEnd();
}

/**
 * Le texte sans ses notes, avec la correspondance de chaque ligne conservée.
 * Une ligne réduite à une note disparaît : une réplique en vers n'est pas coupée.
 */
export function stripNotesWithMap(text: string): StrippedNotes {
  const out: OutputNoteLine[] = [];
  let inComment = false;
  let inCallout = false;
  const lines = textLines(text);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].text;
    if (!inComment && CALLOUT_RE.test(line)) { inCallout = true; continue; }
    if (inCallout && !inComment && QUOTE_RE.test(line)) continue;
    inCallout = false;

    const result = scanLine(line, inComment);
    inComment = result.inComment;
    const { kept, touched } = result.scanned;
    if (!touched) out.push({ text: line, line: i, eol: lines[i].eol });
    else if (kept.trim()) out.push({ text: trimNoteEnd(kept), line: i, eol: lines[i].eol });
  }

  let stripped = '';
  out.forEach((line, i) => {
    stripped += line.text;
    if (i < out.length - 1) stripped += line.eol;
  });
  return { text: stripped, lines: out.map(({ text, line }) => ({ text, line })) };
}

/** Le texte sans ses notes. */
export function stripNotes(text: string): string {
  return stripNotesWithMap(text).text;
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Les notes du texte, dans l'ordre, pour les retrouver et y revenir. */
export function findNotes(text: string): Note[] {
  const notes: Note[] = [];
  let inComment = false;
  let callout: Note | null = null;
  let current: Note | null = null;

  text.split(/\r\n|\n|\r/).forEach((line, i) => {
    if (!inComment) {
      const c = line.match(CALLOUT_RE);
      if (c) {
        callout = { line: i, kind: c[1].toLowerCase(), text: c[2] };
        notes.push(callout);
        return;
      }
      const q = callout && line.match(QUOTE_RE);
      if (callout && q) { callout.text = squash(`${callout.text} ${q[1]}`); return; }
      callout = null;
    }

    const result = scanLine(line, inComment);
    for (const part of result.scanned.comments) {
      if (part.opens || !current) {
        current = { line: i, kind: 'comment', text: '' };
        notes.push(current);
      }
      current.text = squash(`${current.text} ${part.text}`);
    }
    inComment = result.inComment;
    if (!inComment) current = null;
  });
  return notes.map(n => ({ ...n, text: squash(n.text) }));
}

interface LineBounds { start: number; end: number; eol: string }

/** Bornes d’une ligne sans son séparateur, pour préserver exactement les EOL et le reste du fichier. */
function lineBounds(text: string, target: number): LineBounds | null {
  if (target < 0) return null;
  const separators = /\r\n|\n|\r/g;
  let line = 0;
  let start = 0;
  let match: RegExpExecArray | null;
  while ((match = separators.exec(text)) !== null) {
    if (line === target) return { start, end: match.index, eol: match[0] };
    line++;
    start = match.index + match[0].length;
  }
  return line === target ? { start, end: text.length, eol: '' } : null;
}

/** Note de commentaire portée par une ligne, sans la confondre avec un encadré. */
export function lineNoteAt(text: string, line: number): string | null {
  const bounds = lineBounds(text, line);
  if (!bounds) return null;
  const current = text.slice(bounds.start, bounds.end);
  const match = current.match(/%%\s*(.*?)\s*%%/);
  return match?.[1].trim() || null;
}

/** Editabilité de chaque ligne, sans toucher à un commentaire multiple ou multiligne. */
export function canSetLineNotes(text: string): boolean[] {
  const lines = text.split(/\r\n|\n|\r/);
  const editable = Array.from({ length: lines.length }, () => false);
  let inComment = false;
  for (let i = 0; i < lines.length; i++) {
    const current = lines[i];
    const result = scanLine(current, inComment);
    const markers = current.split('%%').length - 1;
    const complete = [...current.matchAll(/%%[\s\S]*?%%/g)].length;
    const hasFollowingNote = LINE_NOTE_RE.test(lines[i + 1] ?? '');
    editable[i] = !inComment && !result.inComment
      && (markers === 0 || markers === 2 && complete === 1)
      && !(markers > 0 && hasFollowingNote);
    inComment = result.inComment;
  }
  return editable;
}

/** Vrai si la ligne peut recevoir une note sans corrompre un commentaire multiligne ou multiple. */
export function canSetLineNote(text: string, line: number): boolean {
  return canSetLineNotes(text)[line] ?? false;
}

/**
 * Ajoute, remplace ou retire le commentaire `%% … %%` d’une ligne du fichier.
 * Seule la portion du commentaire change : les autres lignes, les EOL et les
 * espaces Markdown sont conservés. Une note vide supprime le commentaire.
 */
export function setLineNote(text: string, line: number, note: string): string {
  const bounds = lineBounds(text, line);
  if (!bounds) throw new Error(`La ligne ${line + 1} est introuvable.`);
  const current = text.slice(bounds.start, bounds.end);
  if (!canSetLineNote(text, line)) {
    throw new Error('La note de cette ligne est multiple ou s’étend sur plusieurs lignes.');
  }

  const clean = note.replace(/\s+/g, ' ').trim();
  if (clean.includes('%%')) throw new Error('La note ne peut pas contenir %%.');

  const matches = [...current.matchAll(/%%[\s\S]*?%%/g)];
  const markers = current.split('%%').length - 1;
  if (markers > 0 && (markers % 2 !== 0 || matches.length !== 1)) {
    throw new Error('La note de cette ligne est multiple ou s’étend sur plusieurs lignes.');
  }

  let updated = current;
  if (matches.length === 0) {
    if (!clean) return text;
    const trailing = current.match(/[ \t]*$/)?.[0] ?? '';
    const base = current.slice(0, current.length - trailing.length);
    updated = base.trim() ? `${base.trimEnd()} %% ${clean} %%` : `%% ${clean} %%`;
    updated += trailing;
  } else {
    const match = matches[0];
    const index = match.index ?? 0;
    const before = current.slice(0, index);
    const after = current.slice(index + match[0].length);
    if (clean) {
      const inner = match[0].slice(2, -2);
      const leading = inner.match(/^\s*/)?.[0] ?? '';
      const trailing = inner.trim() ? inner.match(/\s*$/)?.[0] ?? '' : '';
      updated = `${before}%%${leading}${clean}${trailing}%%${after}`;
    } else {
      // Supprimer seulement le commentaire ; ne pas ajouter d’espace entre du texte inline.
      const collapse = before.trim() !== '' && after.trim() !== ''
        && before.endsWith(' ') && after.startsWith(' ')
        && !before.endsWith('  ') && !after.startsWith('  ');
      updated = collapse ? `${before.slice(0, -1)}${after}` : `${before}${after}`;
    }
  }
  return text.slice(0, bounds.start) + updated + text.slice(bounds.end);
}

interface LineCallout {
  start: number;
  end: number;
  prefix: string;
  endingEol: string;
}

/** Encadré de note placé immédiatement après la ligne, avec ses continuations de citation. */
function noteCalloutAfter(text: string, line: number): LineCallout | null {
  const first = lineBounds(text, line + 1);
  if (!first) return null;
  const match = text.slice(first.start, first.end).match(LINE_NOTE_RE);
  const kind = match?.[2].toLowerCase() ?? '';
  if (!match || !isLineNoteKind(kind)) return null;

  let last = first;
  let nextLine = line + 2;
  while (true) {
    const bounds = lineBounds(text, nextLine);
    if (!bounds) break;
    const current = text.slice(bounds.start, bounds.end);
    // Une nouvelle citation ou un nouvel encadré commence un autre bloc.
    if (!QUOTE_RE.test(current) || CALLOUT_RE.test(current)) break;
    last = bounds;
    nextLine++;
  }
  return {
    start: first.start,
    end: last.end + last.eol.length,
    prefix: match[1],
    endingEol: last.eol,
  };
}

function preferredEol(text: string): string {
  return text.match(/\r\n|\n|\r/)?.[0] ?? '\n';
}

/** Une ligne vide ferme l’encadré avant une réplique ou une autre citation. */
function needsCalloutSeparator(remainder: string): boolean {
  return remainder.length > 0 && !/^[ \t]*(?:\r\n|\n|\r)/.test(remainder);
}

function startsWithCallout(remainder: string): boolean {
  return CALLOUT_RE.test(remainder.split(/\r\n|\n|\r/, 1)[0] ?? '');
}

/**
 * Ajoute, remplace ou retire l’encadré de note associé à une ligne.
 * La note est insérée juste après sa source, avec le type choisi (`note` par défaut).
 * Une ancienne note `%% … %%` est convertie seulement quand l’édition est validée.
 */
export function setLineCalloutNote(text: string, line: number, note: string, kind = 'note'): string {
  const bounds = lineBounds(text, line);
  if (!bounds) throw new Error(`La ligne ${line + 1} est introuvable.`);
  if (!canSetLineNote(text, line)) {
    throw new Error('La note de cette ligne est multiple ou s’étend sur plusieurs lignes.');
  }

  const current = text.slice(bounds.start, bounds.end);
  const existing = noteCalloutAfter(text, line);
  if (current.includes(MARK) && existing) throw new Error('La ligne contient plusieurs notes. Actualisez la relecture.');
  if (CALLOUT_RE.test(current)) throw new Error('La note doit être associée à une ligne de texte.');

  const clean = note.replace(/\s+/g, ' ').trim();
  const cleanKind = normalizeNoteKind(kind);
  if (clean.includes('%%')) throw new Error('La note ne peut pas contenir %%.');

  // Une ancienne note de commentaire est convertie seulement quand l’auteur valide l’édition.
  const working = current.includes(MARK) ? setLineNote(text, line, '') : text;
  const updatedBounds = lineBounds(working, line);
  if (!updatedBounds) throw new Error(`La ligne ${line + 1} est introuvable.`);
  const updatedExisting = noteCalloutAfter(working, line);

  if (updatedExisting) {
    if (!clean) {
      const remainder = working.slice(updatedExisting.end);
      const separator = startsWithCallout(remainder) ? updatedExisting.endingEol || preferredEol(working) : '';
      return working.slice(0, updatedExisting.start) + separator + remainder;
    }
    const remainder = working.slice(updatedExisting.end);
    const separator = needsCalloutSeparator(remainder) ? updatedExisting.endingEol || preferredEol(working) : '';
    const prefix = updatedExisting.prefix.replace(/\[![\w-]+\]/i, `[!${cleanKind}]`);
    const replacement = `${prefix}${clean}${updatedExisting.endingEol}${separator}`;
    return working.slice(0, updatedExisting.start) + replacement + remainder;
  }
  if (!clean) return working;

  const callout = `> [!${cleanKind}] ${clean}`;
  const eol = updatedBounds.eol || preferredEol(working);
  if (updatedBounds.eol) {
    const insertion = updatedBounds.end + updatedBounds.eol.length;
    const remainder = working.slice(insertion);
    const separator = needsCalloutSeparator(remainder) ? eol : '';
    return working.slice(0, insertion) + callout + eol + separator + remainder;
  }
  if (working.length === 0) return callout;
  return `${working}${eol}${callout}`;
}
