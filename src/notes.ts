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
const QUOTE_RE     = /^\s*>\s?(.*)$/;
const MARK         = '%%';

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

/** Le texte sans ses notes. Une ligne réduite à une note disparaît : une réplique en vers n'est pas coupée. */
export function stripNotes(text: string): string {
  const out: string[] = [];
  let inComment = false;
  let inCallout = false;
  for (const line of text.split('\n')) {
    if (!inComment && CALLOUT_RE.test(line)) { inCallout = true; continue; }
    if (inCallout && !inComment && QUOTE_RE.test(line)) continue;
    inCallout = false;

    const result = scanLine(line, inComment);
    inComment = result.inComment;
    const { kept, touched } = result.scanned;
    if (!touched) out.push(line);
    else if (kept.trim()) out.push(kept.trimEnd());
  }
  return out.join('\n');
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Les notes du texte, dans l'ordre, pour les retrouver et y revenir. */
export function findNotes(text: string): Note[] {
  const notes: Note[] = [];
  let inComment = false;
  let callout: Note | null = null;
  let current: Note | null = null;

  text.split('\n').forEach((line, i) => {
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
