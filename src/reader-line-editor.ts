import type { ReaderLine, ReaderLineOptions } from './reader-line-types';

function noteButton(line: ReaderLine, open: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'theatre-line-note-text';
  button.textContent = line.note ?? '';
  button.title = 'Modifier la note';
  button.setAttribute('aria-label', 'Modifier la note de cette ligne');
  button.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    open();
  });
  return button;
}

function syncNoteButton(wrapper: HTMLElement, line: ReaderLine, showNotes: boolean, open: () => void): void {
  wrapper.querySelector('.theatre-line-note-text')?.remove();
  if (showNotes && line.note) wrapper.append(noteButton(line, open));
}

function openEditor(root: HTMLElement, wrapper: HTMLElement, line: ReaderLine, options: ReaderLineOptions): void {
  root.querySelectorAll('.theatre-line-note-editor').forEach(editor => editor.remove());
  if (line.fileLine === null || line.editable === false) return;

  const editor = document.createElement('span');
  editor.className = 'theatre-line-note-editor';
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
  editor.append(input, save, cancel);
  wrapper.append(editor);

  const close = () => editor.remove();
  const updateLabel = () => {
    save.textContent = !input.value.trim() && line.note ? 'Supprimer' : line.note ? 'Enregistrer' : 'Ajouter';
  };
  updateLabel();
  input.addEventListener('input', updateLabel);
  cancel.addEventListener('click', close);

  let busy = false;
  const submit = async () => {
    if (busy) return;
    const note = input.value.replace(/\s+/g, ' ').trim();
    if (!note && !line.note) { close(); return; }
    busy = true;
    input.disabled = true;
    save.disabled = true;
    cancel.disabled = true;
    try {
      await options.onSave(line.fileLine!, line.rawText, note);
      line.note = note || null;
      close();
      syncNoteButton(wrapper, line, options.showNotes !== false, () => openEditor(root, wrapper, line, options));
    } catch (error) {
      busy = false;
      input.disabled = false;
      save.disabled = false;
      cancel.disabled = false;
      if (options.onError) options.onError(error);
      else console.error('[Théâtre Writer] Modification de la note impossible :', error);
      input.focus();
    }
  };
  save.addEventListener('click', () => void submit());
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    if (event.key === 'Enter') { event.preventDefault(); void submit(); }
  });
  input.focus();
  input.select();
}

/** Ajoute les contrôles d’une ligne déjà associée à sa source. */
export function addLineControls(root: HTMLElement, wrapper: HTMLElement, line: ReaderLine, options: ReaderLineOptions): void {
  if (line.fileLine === null) return;
  wrapper.dataset.line = String(line.fileLine);
  if (line.editable === false) {
    if (options.showNotes !== false && line.note) {
      const note = document.createElement('span');
      note.className = 'theatre-line-note-text theatre-line-note-readonly';
      note.textContent = line.note;
      wrapper.append(note);
    }
    return;
  }
  const open = () => openEditor(root, wrapper, line, options);
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'theatre-line-note-add';
  add.textContent = '+';
  add.title = line.note ? 'Modifier la note de cette ligne' : 'Ajouter une note à cette ligne';
  add.setAttribute('aria-label', add.title);
  add.dataset.line = String(line.fileLine);
  add.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    open();
  });
  wrapper.prepend(add);
  syncNoteButton(wrapper, line, options.showNotes !== false, open);
}
