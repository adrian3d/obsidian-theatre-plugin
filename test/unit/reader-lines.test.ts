import { describe, expect, it, vi } from 'vitest';
import { decorateReaderLines, sourceLineContexts, type ReaderLine } from '../../src/reader-lines';

function rendered(html: string): HTMLElement {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
}

function line(text: string, fileLine: number | null, note: string | null = null, rawText = text): ReaderLine {
  return { text, rawText, fileLine, note };
}

describe('decorateReaderLines', () => {
  it('ajoute un + à chaque ligne rendue, sans ceux des en-têtes générés', () => {
    const el = rendered('<h3>Scène 1</h3><p><strong>PAUL :</strong> Premier vers.<br>Second vers.</p>');
    const lines = [
      line('### Scène 1', null),
      line('**PAUL :** Premier vers.', 2, null, '**PAUL :** Premier vers.'),
      line('Second vers.', 3),
    ];

    decorateReaderLines(el, lines, { onSave: vi.fn() });

    expect(el.querySelectorAll('.theatre-reader-line')).toHaveLength(3);
    expect(el.querySelectorAll('.theatre-line-note-add')).toHaveLength(2);
    expect([...el.querySelectorAll<HTMLElement>('.theatre-reader-line')].map(line => line.dataset.line))
      .toEqual([undefined, '2', '3']);
  });

  it('navigue entre les lignes avec les flèches quand le + a le focus', () => {
    const el = rendered('<p>Une</p><p>Deux</p><p>Trois</p>');
    document.body.append(el);
    decorateReaderLines(el, [line('Une', 0), line('Deux', 1), line('Trois', 2)], { onSave: vi.fn() });
    const buttons = [...el.querySelectorAll<HTMLButtonElement>('.theatre-line-note-add')];
    expect(buttons).toHaveLength(3);

    buttons[0].focus();
    expect(buttons[0].closest('.theatre-reader-line')!.classList.contains('is-note-line-active')).toBe(true);
    buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(buttons[1]);
    expect(buttons[0].closest('.theatre-reader-line')!.classList.contains('is-note-line-active')).toBe(false);
    expect(buttons[1].closest('.theatre-reader-line')!.classList.contains('is-note-line-active')).toBe(true);
    buttons[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(buttons[2]);
    buttons[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(buttons[2]);
    buttons[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement).toBe(buttons[1]);
    buttons[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement).toBe(buttons[0]);
    buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement).toBe(buttons[0]);
    el.remove();
  });

  it('ouvre un champ et enregistre la note de la ligne choisie', async () => {
    const el = rendered('<p>Une réplique.</p>');
    const onSave = vi.fn().mockResolvedValue(undefined);
    const source = line('Une réplique.', 4, null, 'Une réplique.');
    decorateReaderLines(el, [source], { onSave });

    el.querySelector<HTMLButtonElement>('.theatre-line-note-add')!.click();
    const input = el.querySelector<HTMLInputElement>('.theatre-line-note-input')!;
    expect(input.value).toBe('');
    input.value = '  À adoucir  ';
    el.querySelector<HTMLButtonElement>('.theatre-line-note-save')!.click();

    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(4, 'Une réplique.', 'À adoucir', 'note'));
    await vi.waitFor(() => expect(el.querySelector('.theatre-line-note-editor')).toBeNull());
  });

  it('choisit un type au clavier et valide avec Entrée', async () => {
    const el = rendered('<p>Une réplique.</p>');
    document.body.append(el);
    const onSave = vi.fn().mockResolvedValue(undefined);
    decorateReaderLines(el, [line('Une réplique.', 4)], { onSave });

    const add = el.querySelector<HTMLButtonElement>('.theatre-line-note-add')!;
    add.focus();
    add.click();
    const type = el.querySelector<HTMLSelectElement>('.theatre-line-note-type')!;
    expect(type.value).toBe('note');
    expect([...type.options].map(option => option.value)).toEqual(['note', 'todo', 'question', 'warning', 'idea']);
    expect([...type.options].map(option => option.textContent)).toEqual(['Note', 'À faire', 'Question', 'Attention', 'Idée']);
    expect(type.style.color).toBe('var(--color-blue)');
    expect(type.options[1].style.color).toBe('var(--color-green)');
    expect(document.activeElement).toBe(type);
    type.value = 'todo';
    type.dispatchEvent(new Event('change', { bubbles: true }));
    expect(type.style.color).toBe('var(--color-green)');
    const input = el.querySelector<HTMLInputElement>('.theatre-line-note-input')!;
    input.value = 'À faire';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(4, 'Une réplique.', 'À faire', 'todo'));
    el.remove();
  });

  it('annule avec Échap et rend le focus au bouton +', () => {
    const el = rendered('<p>Une réplique.</p>');
    document.body.append(el);
    decorateReaderLines(el, [line('Une réplique.', 4)], { onSave: vi.fn() });

    const add = el.querySelector<HTMLButtonElement>('.theatre-line-note-add')!;
    add.focus();
    add.click();
    el.querySelector<HTMLSelectElement>('.theatre-line-note-type')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(el.querySelector('.theatre-line-note-editor')).toBeNull();
    expect(document.activeElement).toBe(add);
    el.remove();
  });

  it('quitte le focus de la ligne avec Échap sans quitter la relecture', () => {
    const el = rendered('<p>Une réplique.</p>');
    document.body.append(el);
    decorateReaderLines(el, [line('Une réplique.', 4, 'note')], { onSave: vi.fn() });
    const onEscape = vi.fn();
    el.addEventListener('keydown', onEscape);

    const add = el.querySelector<HTMLButtonElement>('.theatre-line-note-add')!;
    add.focus();
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    add.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(onEscape).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(add);
    expect(add.closest('.theatre-reader-line')!.classList.contains('is-note-line-active')).toBe(false);

    const noteButton = el.querySelector<HTMLButtonElement>('.theatre-line-note-text')!;
    noteButton.focus();
    noteButton.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(onEscape).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(noteButton);
    el.remove();
  });

  it('prérempli le champ et le type avec la note existante', () => {
    const el = rendered('<p>Une réplique.</p>');
    const source = line('Une réplique.', 4, 'trop sec');
    source.noteKind = 'todo';
    decorateReaderLines(el, [source], { onSave: vi.fn() });

    expect(el.querySelector('.theatre-line-note-text')!.textContent).toBe('trop sec');
    el.querySelector<HTMLButtonElement>('.theatre-line-note-add')!.click();
    expect(el.querySelector<HTMLInputElement>('.theatre-line-note-input')!.value).toBe('trop sec');
    expect(el.querySelector<HTMLSelectElement>('.theatre-line-note-type')!.value).toBe('todo');
  });

  it('permet de supprimer une note existante vide', async () => {
    const el = rendered('<p>Une réplique.</p>');
    const onSave = vi.fn().mockResolvedValue(undefined);
    const source = line('Une réplique.', 4, '');
    decorateReaderLines(el, [source], { onSave });

    expect(el.querySelector('.theatre-line-note-text')!.textContent).toBe('[!note]');
    const add = el.querySelector<HTMLButtonElement>('.theatre-line-note-add')!;
    expect(add.title).toContain('Modifier');
    add.click();
    const save = el.querySelector<HTMLButtonElement>('.theatre-line-note-save')!;
    expect(save.textContent).toBe('Supprimer');
    save.click();

    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(4, 'Une réplique.', '', 'note'));
  });

  it('masque le texte des notes en aperçu sans notes, mais laisse la modification possible', () => {
    const el = rendered('<p>Une réplique.</p>');
    decorateReaderLines(el, [line('Une réplique.', 4, 'trop sec')], { onSave: vi.fn(), showNotes: false });

    expect(el.querySelector('.theatre-line-note-text')).toBeNull();
    el.querySelector<HTMLButtonElement>('.theatre-line-note-add')!.click();
    expect(el.querySelector<HTMLInputElement>('.theatre-line-note-input')!.value).toBe('trop sec');
  });

  it('ne confond pas une citation avec la ligne de texte qui la suit', () => {
    const el = rendered('<p>Bonjour</p>');
    decorateReaderLines(el, [line('> Bonjour', 0), line('Bonjour', 1)], { onSave: vi.fn() });

    expect(el.querySelector<HTMLButtonElement>('.theatre-line-note-add')?.dataset.line).toBe('1');
  });

  it('ne associe pas un bloc avec saut de ligne imbriqué à une ligne de code', () => {
    const el = rendered('<p>Visible</p><p><em>one\ntwo</em></p>');
    decorateReaderLines(el, [line('Visible', 0), line('    one two', 1)], { onSave: vi.fn() });

    expect(el.querySelector<HTMLButtonElement>('.theatre-line-note-add')?.dataset.line).toBe('0');
    expect(el.querySelectorAll('.theatre-reader-line')).toHaveLength(1);
  });

  it('calcule le contexte des blocs de code délimités', () => {
    expect(sourceLineContexts('```\none two\n```\nVisible')).toEqual(['code', 'code', 'code', 'text']);
  });

  it('ne confond pas une tabulation avec l’indentation d’un délimiteur de code', () => {
    expect(sourceLineContexts('# Titre\n\t```\nVisible\n```\ncode'))
      .toEqual(['heading', 'code', 'text', 'code', 'code']);
  });

  it('ne associe pas une ligne de code délimité à un paragraphe identique', () => {
    const el = rendered('<p>one two</p>');
    const code = line('one two', 0);
    code.context = 'code';
    decorateReaderLines(el, [code, line('one two', 1)], { onSave: vi.fn() });

    expect(el.querySelector<HTMLButtonElement>('.theatre-line-note-add')?.dataset.line).toBe('1');
  });

  it('laisse une ambiguïté sans bouton plutôt que d’éditer la mauvaise ligne', () => {
    const el = rendered('<p>Bonjour</p>');
    decorateReaderLines(el, [line('Bonjour', 0), line('Bonjour', 1)], { onSave: vi.fn() });

    expect(el.querySelector('.theatre-line-note-add')).toBeNull();
  });

  it('ne propose pas l’édition d’un commentaire multiligne', () => {
    const el = rendered('<p>Avant</p>');
    const source = line('Avant', 0, 'ouvert', 'Avant %% ouvert');
    source.editable = false;
    decorateReaderLines(el, [source], { onSave: vi.fn() });

    expect(el.querySelector('.theatre-line-note-add')).toBeNull();
    expect(el.querySelector('.theatre-line-note-readonly')?.textContent).toBe('ouvert');
  });

  it('conserve le champ ouvert et signale une sauvegarde en échec', async () => {
    const el = rendered('<p>Une réplique.</p>');
    const error = new Error('accès refusé');
    const onError = vi.fn();
    decorateReaderLines(el, [line('Une réplique.', 4)], {
      onSave: vi.fn().mockRejectedValue(error),
      onError,
    });

    el.querySelector<HTMLButtonElement>('.theatre-line-note-add')!.click();
    el.querySelector<HTMLInputElement>('.theatre-line-note-input')!.value = 'Note';
    el.querySelector<HTMLButtonElement>('.theatre-line-note-save')!.click();

    await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(error));
    expect(el.querySelector('.theatre-line-note-editor')).not.toBeNull();
    expect(el.querySelector<HTMLInputElement>('.theatre-line-note-input')!.disabled).toBe(false);
  });
});
