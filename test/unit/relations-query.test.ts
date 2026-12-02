import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { loadRelations } from '../../src/relations-query';

describe('loadRelations', () => {
  it('pièce découpée : liens des fiches, rapports au lever du rideau, puis repères des scènes dans l’ordre', async () => {
    const app = FakeApp.with({
      'H/index.md': '---\npersonnages:\n  - HAMLET\n  - OPHÉLIE\n  - GERTRUDE\n---\n# Hamlet\n',
      'H/Acte I/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.\n\n> [!relation] HAMLET ↔ HORATIO : amitié',
      'H/Acte I/Scène 2.md': '---\nstatut: brouillon\n---\n### Scène 2\n\n**OPHÉLIE :** Non.\n\n> [!relation] HAMLET → OPHÉLIE : rejet\n> Au couvent.',
      'H/Personnages/HAMLET.md': '---\npersonnage: HAMLET\nparents:\n  - "[[GERTRUDE]]"\n---\n# HAMLET\n\n## Relations\n\n- [[OPHÉLIE]] (amour) : il l’aime.\n',
      'H/Personnages/GERTRUDE.md': '---\nenfants: "[[HAMLET]]"\n---\n# GERTRUDE\n',
    });

    const data = await loadRelations(app as never, app.file('H/Acte I/Scène 2.md') as never);

    expect(data.title).toBe('Hamlet');
    expect(data.characters).toEqual(['HAMLET', 'OPHÉLIE', 'GERTRUDE']);
    expect(data.scenes.map(s => s.title)).toEqual(['Acte I › Scène 1', 'Acte I › Scène 2']);
    expect(data.links).toEqual([
      { from: 'GERTRUDE', to: 'HAMLET', kind: 'enfants' },
      { from: 'HAMLET', to: 'GERTRUDE', kind: 'parents' },
    ]);
    expect(data.steps.map(s => [s.scene, s.sceneTitle, s.from, s.to, s.mutual, s.nature, s.file, s.line])).toEqual([
      [-1, 'Au lever du rideau', 'HAMLET', 'OPHÉLIE', false, 'amour', 'H/Personnages/HAMLET.md', null],
      [0, 'Acte I › Scène 1', 'HAMLET', 'HORATIO', true, 'amitié', 'H/Acte I/Scène 1.md', 4],
      [1, 'Acte I › Scène 2', 'HAMLET', 'OPHÉLIE', false, 'rejet', 'H/Acte I/Scène 2.md', 7],
    ]);
    expect(data.steps[2].note).toBe('Au couvent.');
  });

  it('fichier seul : chaque repère est rangé dans la scène qui le précède', async () => {
    const app = FakeApp.with({
      'Pièce.md': '# Pièce\n\n### Scène 1\n\n**A :** a\n\n> [!relation] A → B : crainte\n\n### Scène 2\n\n> [!relation] B → A : mépris\n',
    });

    const data = await loadRelations(app as never, app.file('Pièce.md') as never);

    expect(data.steps.map(s => [s.scene, s.nature, s.line])).toEqual([[0, 'crainte', 6], [1, 'mépris', 10]]);
  });

  it('depuis une fiche, retrouve la pièce', async () => {
    const app = FakeApp.with({
      'H/index.md': '# H\n',
      'H/Scène 1.md': '### Scène 1\n\n> [!relation] A → B : x',
      'H/Personnages/A.md': '# A\n',
    });
    const data = await loadRelations(app as never, app.file('H/Personnages/A.md') as never);
    expect(data.steps.map(s => s.nature)).toEqual(['x']);
  });

  it('donne le groupe de chaque personnage, lu dans sa fiche (propriété groupe)', async () => {
    const app = FakeApp.with({
      'H/index.md': '---\npersonnages:\n  - HAMLET\n  - OPHÉLIE\n  - YORICK\n---\n# Hamlet\n',
      'H/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.',
      'H/Personnages/HAMLET.md': '---\npersonnage: HAMLET\ngroupe: La cour\n---\n# HAMLET\n',
      'H/Personnages/OPHÉLIE.md': '---\ngroupe:\n  - Les Polonius\n---\n# OPHÉLIE\n',
    });
    const data = await loadRelations(app as never, app.file('H/Scène 1.md') as never);
    expect(data.characters).toEqual(['HAMLET', 'OPHÉLIE', 'YORICK']);
    expect(data.groups).toEqual(['La cour', 'Les Polonius', null]);
  });
});

