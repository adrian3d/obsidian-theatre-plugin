import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { Plugin } from '../obsidian';
import { carnetToRefresh, refreshCarnetPages } from '../../src/carnet-sync';
import { openCarnet, syncRelationsPage } from '../../src/carnet';
import { addFixedLink, LINK_CHOICES } from '../../src/relation-ops';
import { updateRelationCanvas } from '../../src/relation-canvas-file';
import TheatreWriterPlugin from '../../src/main';

const PARENT_OF = LINK_CHOICES.find(c => c.label === 'parent de')!;

const play = () => FakeApp.with({
  'D/index.md': '---\npersonnages:\n  - HOMER\n  - KARINE\n---\n# La danse\n',
  'D/Acte I/Scène 1.md': '### Scène 1\n\n**HOMER :** Viens.\n\n**KARINE :** Non.',
  'D/Personnages/HOMER.md': '# HOMER\n',
  'D/Personnages/KARINE.md': '---\npersonnage: KARINE\n---\n# KARINE\n',
});

const canvasEdges = (app: FakeApp) =>
  (JSON.parse(app.vault.text('D/Carnet/Relations.canvas')) as { edges: { label: string }[] }).edges.map(e => e.label);

describe('refreshCarnetPages', () => {
  it('remet à jour la page « Relations » et la carte déjà créées après un lien ajouté', async () => {
    const app = play();
    const scene = app.file('D/Acte I/Scène 1.md');
    await syncRelationsPage(app as never, scene as never);
    await updateRelationCanvas(app as never, scene as never);
    expect(app.vault.text('D/Carnet/Relations.md')).not.toContain('Enfants');

    await addFixedLink(app as never, scene as never, 'HOMER', PARENT_OF, 'KARINE');
    await refreshCarnetPages(app as never, app.file('D/Personnages/HOMER.md') as never);

    expect(app.vault.text('D/Carnet/Relations.md')).toContain('[[KARINE]]');
    expect(canvasEdges(app)).toEqual(['enfants']);
  });

  it('ne crée aucune page que l’auteur n’a pas demandée', async () => {
    const app = play();
    await refreshCarnetPages(app as never, app.file('D/Personnages/HOMER.md') as never);
    expect(app.paths().filter(p => p.startsWith('D/Carnet/'))).toEqual([]);
  });

  it('forcée (« Mettre à jour le carnet ») : crée la page d’accueil qui manque, et dit ce qu’elle a réécrit', async () => {
    const app = play();
    const scene = app.file('D/Acte I/Scène 1.md');
    expect(await refreshCarnetPages(app as never, scene as never, true)).toEqual(['Carnet.md']);
    expect(app.vault.text('D/Carnet/Carnet.md')).toContain('[[HOMER]]');

    await syncRelationsPage(app as never, scene as never);
    expect(await refreshCarnetPages(app as never, scene as never, true)).toEqual(['Carnet.md', 'Relations.md']);
  });

  it('ne remet pas à jour une page à cause d’elle-même, ni hors d’une pièce qui a un carnet', async () => {
    const app = play();
    expect(carnetToRefresh(app as never, app.file('D/Personnages/HOMER.md') as never)).toBeNull();

    await openCarnet(app as never, app.file('D/Acte I/Scène 1.md') as never);
    expect(carnetToRefresh(app as never, app.file('D/Personnages/HOMER.md') as never)).toBe('D/Carnet');
    expect(carnetToRefresh(app as never, app.file('D/Carnet/Relations.md') as never)).toBeNull();
    expect(carnetToRefresh(app as never, app.file('D/Carnet/Carnet.md') as never)).toBeNull();
  });

  it('la carte garde le moment choisi dans la matrice', async () => {
    const app = FakeApp.with({
      'D/index.md': '# La danse\n',
      'D/Scène 1.md': '### Scène 1\n\n**A :** a\n\n> [!relation] A → B : amour',
      'D/Scène 2.md': '### Scène 2\n\n**B :** b\n\n> [!relation] A → B : rejet',
    });
    const scene = app.file('D/Scène 1.md');
    await updateRelationCanvas(app as never, scene as never, 0);
    await refreshCarnetPages(app as never, scene as never);
    expect((JSON.parse(app.vault.text('D/Carnet/Relations.canvas')) as { edges: { label: string }[] }).edges.map(e => e.label)).toEqual(['amour']);

    await updateRelationCanvas(app as never, scene as never, Infinity);
    expect((JSON.parse(app.vault.text('D/Carnet/Relations.canvas')) as { edges: { label: string }[] }).edges.map(e => e.label)).toEqual(['amour → rejet']);
  });
});

describe('le plugin suit les changements de la pièce', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('un lien ajouté met à jour la page « Relations » au calme', async () => {
    vi.useFakeTimers();
    vi.spyOn(Plugin.prototype, 'addCommand').mockImplementation(c => c);
    const app = play();
    await new TheatreWriterPlugin(app as never, { id: 'theatre-writer', version: '0' } as never).onload();
    const scene = app.file('D/Acte I/Scène 1.md');
    await syncRelationsPage(app as never, scene as never);

    await addFixedLink(app as never, scene as never, 'HOMER', PARENT_OF, 'KARINE');
    app.metadataCache.trigger('changed', app.file('D/Personnages/HOMER.md'));
    app.metadataCache.trigger('changed', app.file('D/Personnages/KARINE.md'));
    expect(app.vault.text('D/Carnet/Relations.md')).not.toContain('[[KARINE]]');

    await vi.advanceTimersByTimeAsync(1600);
    await vi.waitFor(() => expect(app.vault.text('D/Carnet/Relations.md')).toContain('[[KARINE]]'));
  });
});
