import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { prepareExport } from '../../src/export-context';

describe('prepareExport', () => {
  it('assemble une pièce découpée, avec le titre, l’auteur et la distribution de l’index, et propose le dossier de la pièce', async () => {
    const app = FakeApp.with({
      'Théâtre/Roméo/index.md': '---\nauteur: William Shakespeare\npersonnages:\n  - ROMÉO, un Montaigu\n  - JULIETTE\n---\n# Roméo : Juliette\n',
      'Théâtre/Roméo/Acte I/Scène 1.md': '**ROMÉO :** Ô.',
    });

    const ctx = await prepareExport(app as never, app.file('Théâtre/Roméo/Acte I/Scène 1.md') as never);

    expect(ctx).toEqual({
      raw: '# Roméo : Juliette\n\n## Acte I\n\n### Scène 1\n\n**ROMÉO :** Ô.',
      title: 'Roméo : Juliette',
      cast: [{ name: 'ROMÉO', description: 'un Montaigu' }, { name: 'JULIETTE', description: '' }],
      author: 'William Shakespeare',
      defaultFilename: 'Roméo - Juliette',
      outputDir: 'Théâtre/Roméo',
    });
  });

  it('prend le nom du dossier quand l’index n’a pas de titre', async () => {
    const app = FakeApp.with({
      'Farce/index.md': '---\npersonnages:\n  - ARLEQUIN\n---\n',
      'Farce/Scène 1.md': '**ARLEQUIN :** Hé.',
    });

    const ctx = await prepareExport(app as never, app.file('Farce/Scène 1.md') as never);

    expect(ctx.title).toBe('Farce');
    expect(ctx.defaultFilename).toBe('Farce');
    expect(ctx.raw).toBe('# Farce\n\n### Scène 1\n\n**ARLEQUIN :** Hé.');
  });

  it('exporte un fichier unique tel quel, frontmatter compris, titré par son # et rangé dans son dossier', async () => {
    const content = '---\npersonnages:\n  - HAMLET\n---\n# Hamlet   le   prince ?\n\n**HAMLET :** Être.\n';
    const app = FakeApp.with({ 'Théâtre/Hamlet.md': content });

    const ctx = await prepareExport(app as never, app.file('Théâtre/Hamlet.md') as never);

    expect(ctx).toEqual({
      raw: content,
      title: 'Hamlet   le   prince ?',
      cast: [{ name: 'HAMLET', description: '' }],
      author: '',
      defaultFilename: 'Hamlet le prince -',
      outputDir: 'Théâtre',
    });
  });

  it('titre un fichier sans # par son nom, et le range à la racine du coffre (« / »)', async () => {
    const app = FakeApp.with({ 'Brouillon.md': '**A :** a' });

    const ctx = await prepareExport(app as never, app.file('Brouillon.md') as never);

    expect(ctx.title).toBe('Brouillon');
    expect(ctx.cast).toEqual([]);
    expect(ctx.outputDir).toBe('/');
  });
});
