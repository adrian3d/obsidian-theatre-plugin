import { describe, expect, it } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { FakeApp } from '../../obsidian/fake-app';
import { NewCarnetSheetModal } from '../../../src/modals/new-carnet-sheet-modal';

async function create(app: FakeApp, from: string, genre: string, name: string) {
  const modal = new NewCarnetSheetModal(app as never, app.file(from) as never);
  modal.open();
  const button = [...modal.contentEl.querySelectorAll<HTMLButtonElement>('.theatre-character-btn')].find(b => b.textContent === genre)!;
  button.click();
  const input = modal.contentEl.querySelector<HTMLInputElement>('input[type=text]')!;
  input.value = name;
  input.dispatchEvent(new Event('input'));
  await flushPromises();
  modal.contentEl.querySelector<HTMLButtonElement>('.theatre-confirm-btn')!.click();
  await flushPromises();
}

describe('NewCarnetSheetModal', () => {
  const play = () => FakeApp.with({
    'Hamlet/index.md': '---\npersonnages:\n  - OPHÉLIE, fille de Polonius\n---\n# Hamlet\n',
    'Hamlet/Acte I/Scène 1.md': '**HAMLET :** Être.',
  });

  it('« Personnage » crée la fiche du personnage, en capitales, dans Personnages, et l’ouvre', async () => {
    const app = play();

    await create(app, 'Hamlet/Acte I/Scène 1.md', 'Personnage', 'ophélie');

    expect(app.vault.text('Hamlet/Personnages/OPHÉLIE.md')).toMatch(/^---\npersonnage: OPHÉLIE\n[\s\S]*\n# OPHÉLIE\n\n> fille de Polonius\n/);
    expect(app.workspace.getActiveFile()?.path).toBe('Hamlet/Personnages/OPHÉLIE.md');
  });

  it('un genre du carnet crée la fiche dans le carnet et l’ouvre', async () => {
    const app = play();

    await create(app, 'Hamlet/index.md', 'Lieu', 'Elseneur');

    expect(app.paths()).toContain('Hamlet/Carnet/Lieux/Elseneur.md');
    expect(app.workspace.getActiveFile()?.path).toBe('Hamlet/Carnet/Lieux/Elseneur.md');
  });
});
