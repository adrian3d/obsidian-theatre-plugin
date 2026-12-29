import { describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { FakeApp } from '../obsidian/fake-app';
import { MarkdownRenderer, notices } from '../obsidian';
import { PlayReaderView } from '../../src/reader-view';

describe('PlayReaderView — notes de ligne', () => {
  it('enregistre le champ dans le fichier et affiche la note dans la relecture', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n',
      'P/Scène 1.md': '### Scène 1\n\n**A :** Oui.\n',
    });
    vi.spyOn(MarkdownRenderer, 'render').mockImplementation(async (_app, markdown, el) => {
      el.innerHTML = markdown.includes('**A :**')
        ? '<h3>Scène 1</h3><p><strong>A :</strong> Oui.</p>'
        : '<p>Aucune réplique.</p>';
    });
    const view = new PlayReaderView({ app } as never);
    await view.setState({ file: 'P/Scène 1.md' }, {} as never);
    await flushPromises();

    const add = await vi.waitFor(() => {
      const button = view.contentEl.querySelector<HTMLButtonElement>('.theatre-line-note-add[data-line="2"]');
      expect(button).not.toBeNull();
      return button!;
    });
    add.click();
    const wrapper = add.parentElement!;
    wrapper.querySelector<HTMLInputElement>('.theatre-line-note-input')!.value = 'À revoir';
    wrapper.querySelector<HTMLButtonElement>('.theatre-line-note-save')!.click();

    await vi.waitFor(() => expect(app.vault.text('P/Scène 1.md'))
      .toBe('### Scène 1\n\n**A :** Oui.\n> [!note] À revoir\n'));
    await vi.waitFor(() => expect(view.contentEl.querySelector('.theatre-line-note-text')?.textContent).toBe('À revoir'));
    await view.onClose();
  });

  it('restaure le focus sur la ligne après l’enregistrement au clavier', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n',
      'P/Scène 1.md': '### Scène 1\n\n**A :** Oui.\n',
    });
    vi.spyOn(MarkdownRenderer, 'render').mockImplementation(async (_app, _markdown, el) => {
      el.innerHTML = '<h3>Scène 1</h3><p><strong>A :</strong> Oui.</p>';
    });
    const view = new PlayReaderView({ app } as never);
    document.body.append(view.contentEl);
    await view.setState({ file: 'P/Scène 1.md' }, {} as never);
    await flushPromises();

    const add = await vi.waitFor(() => {
      const button = view.contentEl.querySelector<HTMLButtonElement>('.theatre-line-note-add[data-line="2"]');
      expect(button).not.toBeNull();
      return button!;
    });
    add.click();
    const input = add.parentElement!.querySelector<HTMLInputElement>('.theatre-line-note-input')!;
    input.value = 'Note';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    await vi.waitFor(() => expect(app.vault.text('P/Scène 1.md')).toContain('> [!note] Note'));
    await vi.waitFor(() => {
      const current = view.contentEl.querySelector<HTMLButtonElement>('.theatre-line-note-add[data-line="2"]');
      expect(current).not.toBeNull();
      expect(document.activeElement).toBe(current);
    });
    await view.onClose();
    view.contentEl.remove();
  });

  it('refuse l’écriture si le fichier a changé après le rendu, même avec des lignes identiques', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = FakeApp.with({
      'P/index.md': '# P\n',
      'P/Scène 1.md': '### Scène 1\n\n**A :** Oui.\n',
    });
    vi.spyOn(MarkdownRenderer, 'render').mockImplementation(async (_app, _markdown, el) => {
      el.innerHTML = '<h3>Scène 1</h3><p><strong>A :</strong> Oui.</p>';
    });
    const view = new PlayReaderView({ app } as never);
    await view.setState({ file: 'P/Scène 1.md' }, {} as never);
    await flushPromises();
    const add = await vi.waitFor(() => {
      const button = view.contentEl.querySelector<HTMLButtonElement>('.theatre-line-note-add[data-line="2"]');
      expect(button).not.toBeNull();
      return button!;
    });

    app.vault.put('P/Scène 1.md', '### Scène 1\n\n**A :** Oui.\n**A :** Oui.\n');
    add.click();
    const wrapper = add.parentElement!;
    wrapper.querySelector<HTMLInputElement>('.theatre-line-note-input')!.value = 'Note';
    wrapper.querySelector<HTMLButtonElement>('.theatre-line-note-save')!.click();

    await vi.waitFor(() => expect(notices.some(notice => notice.message.includes('La ligne a changé'))).toBe(true));
    expect(app.vault.text('P/Scène 1.md')).toBe('### Scène 1\n\n**A :** Oui.\n**A :** Oui.\n');
    await view.onClose();
  });

  it('retrouve un encadré de type choisi et le modifie sans absorber la réplique suivante', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n',
      'P/Scène 1.md': '### Scène 1\n\n**A :** Oui.\n> [!todo] À faire\n\n**B :** Non.\n',
    });
    vi.spyOn(MarkdownRenderer, 'render').mockImplementation(async (_app, _markdown, el) => {
      el.innerHTML = '<h3>Scène 1</h3><p><strong>A :</strong> Oui.</p><p><strong>B :</strong> Non.</p>';
    });
    const view = new PlayReaderView({ app } as never);
    await view.setState({ file: 'P/Scène 1.md' }, {} as never);
    await flushPromises();

    await vi.waitFor(() => expect(view.contentEl.querySelector('.theatre-line-note-text')?.textContent).toBe('À faire'));
    const add = view.contentEl.querySelector<HTMLButtonElement>('.theatre-line-note-add[data-line="2"]')!;
    add.click();
    const wrapper = add.parentElement!;
    wrapper.querySelector<HTMLSelectElement>('.theatre-line-note-type')!.value = 'question';
    wrapper.querySelector<HTMLInputElement>('.theatre-line-note-input')!.value = 'Pourquoi ?';
    wrapper.querySelector<HTMLButtonElement>('.theatre-line-note-save')!.click();

    await vi.waitFor(() => expect(app.vault.text('P/Scène 1.md'))
      .toBe('### Scène 1\n\n**A :** Oui.\n> [!question] Pourquoi ?\n\n**B :** Non.\n'));
    await vi.waitFor(() => expect(view.contentEl.querySelector('.theatre-line-note-text')?.textContent).toBe('Pourquoi ?'));
    await view.onClose();
  });
});
