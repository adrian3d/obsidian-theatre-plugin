import type { Editor } from 'obsidian';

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
