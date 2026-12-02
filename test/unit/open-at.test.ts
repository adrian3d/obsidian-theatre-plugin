import { describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { openAt, openPlayView } from '../../src/ui/open-at';

const twoPlays = () => FakeApp.with({
  'Hamlet/index.md':             '---\npersonnages:\n  - HAMLET\n---\n# Hamlet\n',
  'Hamlet/Acte I/Scène 1.md':    '### Scène 1\n',
  'Hamlet/Acte I/Scène 2.md':    '### Scène 2\n',
  'Hamlet/Personnages/HAMLET.md': 'fiche',
  'Phèdre.md':                   '# Phèdre\n',
});

function tab(state: Record<string, unknown>) {
  return { view: { getState: () => state }, setViewState: vi.fn(async () => undefined) };
}

describe('openPlayView', () => {
  it('reprend l’onglet de la même vue pour la même pièce, depuis n’importe lequel de ses fichiers', async () => {
    const app  = twoPlays();
    const open = tab({ file: 'Hamlet/Acte I/Scène 1.md' });
    app.workspace.leaves.push(open);
    const getLeaf = vi.spyOn(app.workspace, 'getLeaf');

    await openPlayView(app as never, 'theatre-presence', app.file('Hamlet/Personnages/HAMLET.md') as never);

    expect(getLeaf).not.toHaveBeenCalled();
    expect(open.setViewState).toHaveBeenCalledWith({
      type: 'theatre-presence', active: true, state: { file: 'Hamlet/Personnages/HAMLET.md' },
    });
  });

  it('ouvre un nouvel onglet pour une autre pièce, avec l’état demandé', async () => {
    const app = twoPlays();
    app.workspace.leaves.push(tab({ file: 'Hamlet/index.md' }));
    const getLeaf = vi.spyOn(app.workspace, 'getLeaf');

    await openPlayView(app as never, 'theatre-version-view', app.file('Phèdre.md') as never, { version: 'v.md' });

    expect(getLeaf).toHaveBeenCalledWith('tab');
  });
});

describe('openAt', () => {
  it('ouvre le fichier dans un nouvel onglet s’il n’est affiché nulle part', async () => {
    const app = twoPlays();
    const getLeaf = vi.spyOn(app.workspace, 'getLeaf');

    await openAt(app as never, app.file('Phèdre.md') as never);

    expect(getLeaf).toHaveBeenCalledWith('tab');
    expect(app.workspace.activeFile?.path).toBe('Phèdre.md');
  });
});
