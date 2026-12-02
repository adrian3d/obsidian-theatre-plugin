import type { Editor } from 'obsidian';
import { relationMarker, type Rapport } from './relations';
import { applyLineEdits, firstSceneNumber, nextSceneHeading, renumberHeadings, usesContinuousNumbering } from './numbering';

/** Remplace uniquement la portion qui change : une seule étape d'annulation, curseur et défilement préservés ailleurs. */
export function replaceDocument(editor: Editor, next: string): void {
  const current = editor.getValue();
  if (current === next) return;
  const max = Math.min(current.length, next.length);
  let start = 0;
  while (start < max && current[start] === next[start]) start++;
  let end = 0;
  while (end < max - start && current[current.length - 1 - end] === next[next.length - 1 - end]) end++;
  editor.replaceRange(
    next.slice(start, next.length - end),
    editor.offsetToPos(start),
    editor.offsetToPos(current.length - end),
  );
}

export function renumberInEditor(editor: Editor): number {
  const lines = editor.getValue().split('\n');
  const edits = renumberHeadings(lines);
  if (edits.length) replaceDocument(editor, applyLineEdits(lines, edits).join('\n'));
  return edits.length;
}

export function insertNumberedScene(editor: Editor): void {
  const lines   = editor.getValue().split('\n');
  const cursor  = editor.getCursor().line;
  const at      = lines[cursor].trim() === '' ? cursor : cursor + 1;
  const before  = at > 0 && lines[at - 1].trim() !== '' ? [''] : [];
  const after   = at < lines.length && lines[at].trim() !== '' ? [''] : [];
  const next    = [...lines.slice(0, at), ...before, nextSceneHeading(lines, at), '', '', ...after, ...lines.slice(at)];
  const edits   = renumberHeadings(next, usesContinuousNumbering(lines), firstSceneNumber(lines));

  replaceDocument(editor, applyLineEdits(next, edits).join('\n'));
  editor.setCursor({ line: at + before.length + 2, ch: 0 });
}

/** Sélection → `*sélection*` ; fin de ligne → nouvelle didascalie sous la ligne ; sinon `*|*` sur place. */
export function insertStageDirection(editor: Editor): void {
  const selection = editor.getSelection();
  if (selection) {
    editor.replaceSelection(`*${selection}*`);
    return;
  }
  const cursor = editor.getCursor();
  const line   = editor.getLine(cursor.line);
  if (line.trim() !== '' && cursor.ch === line.length) {
    editor.replaceRange('\n\n**', cursor);
    editor.setCursor({ line: cursor.line + 2, ch: 1 });
    return;
  }
  editor.replaceRange('**', cursor);
  editor.setCursor({ line: cursor.line, ch: cursor.ch + 1 });
}

/** Réplique de `name` sur la ligne vide (ou le « ** » commencé) du curseur, sinon deux lignes plus bas. */
export function insertReplyLabel(editor: Editor, name: string): void {
  const { line } = editor.getCursor();
  const text     = editor.getLine(line);
  const label    = `**${name} :** `;
  if (text.trim() === '' || text.trim() === '**') {
    editor.setLine(line, label);
    editor.setCursor({ line, ch: label.length });
    return;
  }
  editor.replaceRange(`\n\n${label}`, { line, ch: text.length });
  editor.setCursor({ line: line + 2, ch: label.length });
}

/** Sélection → `%% sélection %%` ; sinon un commentaire vide au curseur, prêt à écrire. */
export function insertNote(editor: Editor): void {
  const selection = editor.getSelection();
  if (selection) {
    editor.replaceSelection(`%% ${selection} %%`);
    return;
  }
  const cursor = editor.getCursor();
  editor.replaceRange('%%  %%', cursor);
  editor.setCursor({ line: cursor.line, ch: cursor.ch + 3 });
}

/** Repère de relation au curseur : sur la ligne vide, sinon sous la ligne, séparé du texte par des lignes vides. */
export function insertRelationMarker(editor: Editor, rapport: Rapport): void {
  const marker = relationMarker(rapport);
  const height = marker.split('\n').length;
  const { line } = editor.getCursor();
  const text = editor.getLine(line);
  if (text.trim() === '') {
    editor.setLine(line, `${marker}\n`);
    editor.setCursor({ line: line + height, ch: 0 });
    return;
  }
  editor.replaceRange(`\n\n${marker}\n`, { line, ch: text.length });
  editor.setCursor({ line: line + 1 + height, ch: 0 });
}
