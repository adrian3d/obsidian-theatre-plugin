import { describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { breadcrumbsPlugin } from '../../src/breadcrumbs-bridge';
import { syncFamilyTreePage } from '../../src/family-tree-page';

const play = () => FakeApp.with({
  'D/index.md': '---\npersonnages:\n  - MARTHE\n  - PAUL\n  - CLAIRE\n---\n# La danse\n',
  'D/Scène 1.md': '### Scène 1\n\n**MARTHE :** Viens.',
  'D/Personnages/MARTHE.md': '---\nenfants:\n  - "[[PAUL]]"\n---\n# MARTHE\n',
  'D/Personnages/PAUL.md': '---\npersonnage: PAUL\n---\n# PAUL\n',
});

/** Breadcrumbs installé et activé, réduit à ce dont on se sert. */
const withBreadcrumbs = (app: FakeApp) => {
  const plugin = {
    settings: { edge_fields: [], edge_field_groups: [], implied_relations: { transitive: [] } },
    saveSettings: vi.fn(async () => undefined),
    rebuildGraph: vi.fn(async () => undefined),
  };
  Object.assign(app, { plugins: { enabledPlugins: new Set(['breadcrumbs']), getPlugin: () => plugin } });
  return plugin;
};

describe('page « Arbre généalogique »', () => {
  it('liste la parenté de chaque famille et place l’arbre de Breadcrumbs depuis l’ancêtre', async () => {
    const app = play();
    await syncFamilyTreePage(app as never, app.file('D/Scène 1.md') as never);
    const page = app.vault.text('D/Carnet/Arbre généalogique.md');

    expect(page).toContain('# Arbre généalogique — La danse');
    expect(page).toContain('## MARTHE\n\n- **MARTHE** — Enfants : PAUL\n- **PAUL** — Parents : MARTHE\n\n```breadcrumbs\ntype: mermaid\nstart-note: D/Personnages/MARTHE.md');
  });

  it('sans parenté, le dit', async () => {
    const app = FakeApp.with({ 'D/index.md': '# La danse\n', 'D/Scène 1.md': '### Scène 1\n\n**A :** a' });
    await syncFamilyTreePage(app as never, app.file('D/Scène 1.md') as never);
    expect(app.vault.text('D/Carnet/Arbre généalogique.md')).toContain('Aucun lien de parenté dans les fiches.');
  });

  it('demande à Breadcrumbs de reconstruire son graphe quand la parenté change, pas sinon', async () => {
    const app = play();
    const bc = withBreadcrumbs(app);
    const scene = app.file('D/Scène 1.md');
    await syncFamilyTreePage(app as never, scene as never);
    await syncFamilyTreePage(app as never, scene as never);
    expect(bc.rebuildGraph).toHaveBeenCalledTimes(1);

    await app.vault.modify(app.file('D/Personnages/PAUL.md') as never, '---\npersonnage: PAUL\nconjoint: "[[CLAIRE]]"\n---\n# PAUL\n');
    await syncFamilyTreePage(app as never, scene as never);
    expect(bc.rebuildGraph).toHaveBeenCalledTimes(2);
    expect(app.vault.text('D/Carnet/Arbre généalogique.md')).toContain('- **PAUL** — Parents : MARTHE · Conjoint : CLAIRE');
  });
});

describe('breadcrumbsPlugin', () => {
  it('ne trouve Breadcrumbs que s’il est activé et expose ses réglages', () => {
    const app = play();
    expect(breadcrumbsPlugin(app as never)).toBeNull();
    const bc = withBreadcrumbs(app);
    expect(breadcrumbsPlugin(app as never)).toBe(bc);
    Object.assign(app, { plugins: { enabledPlugins: new Set(['breadcrumbs']), getPlugin: () => ({ settings: {} }) } });
    expect(breadcrumbsPlugin(app as never)).toBeNull();
  });
});
