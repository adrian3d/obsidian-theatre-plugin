import { describe, expect, it } from 'vitest';
import { FakeApp } from '../../obsidian/fake-app';
import { openMarkdownView } from '../../obsidian/fake-editor';
import { activePlayFile } from '../../../src/features/feature';

const vault = () => FakeApp.with({
  'H/index.md':              '---\npersonnages:\n  - HAMLET\n---\n# Hamlet\n',
  'H/Acte I/Scène 1.md':     '### Scène 1\n',
  'H/Personnages/HAMLET.md': '# HAMLET\n',
  'Brouillon.md':            '**A :** Oui.\n**B :** Non.\n',
  'Courses.md':              '# Courses\n\n**Pain :** deux\n',
});

describe('activePlayFile', () => {
  it('reconnaît une scène, une fiche de la pièce et une note de deux répliques ouverte dans l’éditeur', () => {
    const app = vault();
    for (const path of ['H/Acte I/Scène 1.md', 'H/Personnages/HAMLET.md']) {
      app.workspace.activeFile = app.file(path);
      expect(activePlayFile(app as never)?.path).toBe(path);
    }
    openMarkdownView(app, app.file('Brouillon.md'), '**A :** Oui.\n**B :** Non.\n', { active: true });
    app.workspace.activeFile = app.file('Brouillon.md');
    expect(activePlayFile(app as never)?.path).toBe('Brouillon.md');
  });

  it('écarte une note qui n’a rien d’une pièce', () => {
    const app = vault();
    openMarkdownView(app, app.file('Courses.md'), '# Courses\n\n**Pain :** deux\n', { active: true });
    app.workspace.activeFile = app.file('Courses.md');
    expect(activePlayFile(app as never)).toBeNull();
  });
});
