import { NOTE_CALLOUTS, noteTypeColor, noteTypeLabel } from './note-input';
import type { ReaderLine, ReaderLineOptions } from './reader-line-types';

function hasNote(line: ReaderLine): boolean {
  return line.note !== null && line.note !== undefined;
}

function consumeEscape(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopImmediatePropagation();
}

function releaseLineFocus(event: KeyboardEvent): void {
  consumeEscape(event);
  (event.currentTarget as HTMLElement | null)?.blur();
}

function noteLabel(line: ReaderLine): string {
  const kind = line.noteKind && line.noteKind !== 'comment' ? line.noteKind : 'note';
  return line.note || `[!${kind}]`;
}

function noteButton(line: ReaderLine, open: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'theatre-line-note-text';
  button.textContent = noteLabel(line);
  button.title = 'Modifier la note';
  button.setAttribute('aria-label', 'Modifier la note de cette ligne');
  button.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    open();
  });
  button.addEventListener('keydown', event => {
    if (event.key === 'Escape') releaseLineFocus(event);
  });
  return button;
}

function syncNoteButton(wrapper: HTMLElement, line: ReaderLine, showNotes: boolean, open: () => void): void {
  wrapper.querySelector('.theatre-line-note-text')?.remove();
  if (showNotes && hasNote(line)) wrapper.append(noteButton(line, open));
}

function openEditor(root: HTMLElement, wrapper: HTMLElement, line: ReaderLine, options: ReaderLineOptions): void {
  root.querySelectorAll('.theatre-line-note-editor').forEach(editor => editor.remove());
  if (line.fileLine === null || line.editable === false) return;

  const editor = document.createElement('span');
  editor.className = 'theatre-line-note-editor';
  const type = document.createElement('select');
  type.className = 'theatre-line-note-type';
  type.setAttribute('aria-label', 'Type de note');
  type.title = 'Type de note';
  const currentKind = line.noteKind === 'comment' ? 'note' : line.noteKind ?? 'note';
  const kinds = NOTE_CALLOUTS.map(note => note.kind as string);
  if (!kinds.includes(currentKind)) kinds.push(currentKind);
  for (const kind of kinds) {
    const option = document.createElement('option');
    option.value = kind;
    const known = NOTE_CALLOUTS.find(note => note.kind === kind);
    option.textContent = noteTypeLabel(kind);
    option.title = known?.label ?? '';
    option.dataset.kind = kind;
    option.style.color = noteTypeColor(kind);
    type.append(option);
  }
  type.value = currentKind;
  const syncTypeColor = () => {
    type.dataset.kind = type.value;
    type.style.color = noteTypeColor(type.value);
  };
  syncTypeColor();
  type.addEventListener('change', syncTypeColor);
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'theatre-line-note-input';
  input.value = line.note ?? '';
  input.placeholder = 'Note (non exportée)';
  input.setAttribute('aria-label', 'Note de cette ligne');

  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'theatre-line-note-save';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'theatre-line-note-cancel';
  cancel.textContent = 'Annuler';
  editor.append(type, input, save, cancel);
  wrapper.append(editor);

  const close = () => {
    editor.remove();
    wrapper.querySelector<HTMLButtonElement>('.theatre-line-note-add')?.focus();
  };
  const updateLabel = () => {
    save.textContent = !input.value.trim() && hasNote(line) ? 'Supprimer' : hasNote(line) ? 'Enregistrer' : 'Ajouter';
  };
  updateLabel();
  input.addEventListener('input', updateLabel);
  cancel.addEventListener('click', close);

  let busy = false;
  const submit = async () => {
    if (busy) return;
    const note = input.value.replace(/\s+/g, ' ').trim();
    if (!note && !hasNote(line)) { close(); return; }
    const focusRoot = root.closest<HTMLElement>('.theatre-reader-body');
    if (focusRoot && line.fileLine !== null) {
      focusRoot.dataset.noteFocusLine = String(line.fileLine);
      focusRoot.dataset.noteFocusFile = line.filePath ?? '';
    }
    busy = true;
    type.disabled = true;
    input.disabled = true;
    save.disabled = true;
    cancel.disabled = true;
    try {
      await options.onSave(line.fileLine!, line.rawText, note, type.value);
      line.note = note || null;
      line.noteKind = type.value;
      close();
      syncNoteButton(wrapper, line, options.showNotes !== false, () => openEditor(root, wrapper, line, options));
    } catch (error) {
      busy = false;
      focusRoot?.removeAttribute('data-note-focus-line');
      focusRoot?.removeAttribute('data-note-focus-file');
      type.disabled = false;
      input.disabled = false;
      save.disabled = false;
      cancel.disabled = false;
      if (options.onError) options.onError(error);
      else console.error('[Théâtre Writer] Modification de la note impossible :', error);
      input.focus();
    }
  };
  save.addEventListener('click', () => void submit());
  editor.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    consumeEscape(event);
    close();
  });
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    void submit();
  });
  type.focus();
}

/** Ajoute les contrôles d’une ligne déjà associée à sa source. */
export function addLineControls(root: HTMLElement, wrapper: HTMLElement, line: ReaderLine, options: ReaderLineOptions): void {
  if (line.fileLine === null) return;
  wrapper.dataset.line = String(line.fileLine);
  if (line.filePath) wrapper.dataset.file = line.filePath;
  if (line.editable === false) {
    if (options.showNotes !== false && hasNote(line)) {
      const note = document.createElement('span');
      note.className = 'theatre-line-note-text theatre-line-note-readonly';
      note.textContent = noteLabel(line);
      wrapper.append(note);
    }
    return;
  }
  const open = () => openEditor(root, wrapper, line, options);
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'theatre-line-note-add';
  add.textContent = '+';
  add.title = hasNote(line) ? 'Modifier la note de cette ligne' : 'Ajouter une note à cette ligne';
  add.setAttribute('aria-label', add.title);
  add.dataset.line = String(line.fileLine);
  if (line.filePath) add.dataset.file = line.filePath;
  add.addEventListener('focus', () => wrapper.classList.add('is-note-line-active'));
  add.addEventListener('blur', () => wrapper.classList.remove('is-note-line-active'));
  add.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      releaseLineFocus(event);
      return;
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('.theatre-line-note-add')];
    const index = buttons.indexOf(add);
    if (index < 0) return;
    event.preventDefault();
    event.stopPropagation();
    const next = buttons[index + (event.key === 'ArrowDown' ? 1 : -1)];
    next?.focus();
  });
  add.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    open();
  });
  wrapper.prepend(add);
  syncNoteButton(wrapper, line, options.showNotes !== false, open);
}
