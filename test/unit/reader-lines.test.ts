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

    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(4, 'Une réplique.', 'À adoucir'));
    await vi.waitFor(() => expect(el.querySelector('.theatre-line-note-editor')).toBeNull());
  });

  it('prérempli le champ avec la note existante et l’affiche en relecture', () => {
    const el = rendered('<p>Une réplique.</p>');
    decorateReaderLines(el, [line('Une réplique.', 4, 'trop sec')], { onSave: vi.fn() });

    expect(el.querySelector('.theatre-line-note-text')!.textContent).toBe('trop sec');
    el.querySelector<HTMLButtonElement>('.theatre-line-note-add')!.click();
    expect(el.querySelector<HTMLInputElement>('.theatre-line-note-input')!.value).toBe('trop sec');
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
