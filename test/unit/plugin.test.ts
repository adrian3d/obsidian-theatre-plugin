import { describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { Menu, Plugin, TFolder } from '../obsidian';
import TheatreWriterPlugin from '../../src/main';
import { PresenceView } from '../../src/presence-view';
import { DEFAULT_SETTINGS } from '../../src/types';

interface Command {
  id: string;
  name: string;
  hotkeys?: { modifiers: string[]; key: string }[];
  callback?: () => void;
  checkCallback?: (checking: boolean) => boolean;
  editorCallback?: unknown;
}

async function load(files: Record<string, string> = {}) {
  const app = FakeApp.with(files);
  const commands: Command[] = [];
  const views: string[] = [];
  vi.spyOn(Plugin.prototype, 'addCommand').mockImplementation(c => { commands.push(c as Command); return c; });
  vi.spyOn(Plugin.prototype, 'registerView').mockImplementation(type => { views.push(type); });
  const plugin = new TheatreWriterPlugin(app as never, { id: 'theatre-writer', version: '0' } as never);
  await plugin.onload();
  return { app, plugin, commands, views, command: (id: string) => commands.find(c => c.id === id)! };
}


const PIECE = '---\npersonnages:\n  - HAMLET\n---\n# Pièce\n';

describe('TheatreWriterPlugin', () => {
  it('déclare les mêmes commandes (identifiants stables pour les raccourcis des utilisateurs)', async () => {
    const { commands } = await load();
    const byId = (a: unknown[], b: unknown[]) => String(a[0]).localeCompare(String(b[0]));

    expect(commands.map(c => [c.id, c.name, c.hotkeys ?? null]).sort(byId)).toEqual([
      ['new-play', 'Nouvelle pièce…', null],
      ['new-scene', 'Nouvelle scène…', null],
      ['insert-character-line', 'Insérer une réplique…', [{ modifiers: ['Mod', 'Shift'], key: 'r' }]],
      ['insert-stage-direction', 'Insérer une didascalie', [{ modifiers: ['Mod', 'Shift'], key: 'd' }]],
      ['insert-scene', 'Insérer une scène numérotée', null],
      ['renumber', 'Renuméroter les actes et scènes', null],
      ['next-scene', 'Scène suivante', null],
      ['previous-scene', 'Scène précédente', null],
      ['go-to-scene', 'Aller à la scène…', null],
      ['toggle-structure', 'Structure de la pièce', null],
      ['focus-structure', 'Focus sur la structure', [{ modifiers: ['Mod', 'Shift'], key: 's' }]],
      ['insert-note', 'Insérer une note (non exportée)', [{ modifiers: ['Mod', 'Alt'], key: 'n' }]],
      ['play-notes', 'Notes de la pièce', null],
      ['new-carnet-sheet', 'Nouvelle fiche : personnage, lieu, accessoire…', null],
      ['open-carnet', 'Carnet de la pièce', null],
      ['refresh-carnet', 'Mettre à jour le carnet', null],
      ['play-relations', 'Relations de la pièce', null],
      ['open-distribution', 'Tableau des fiches (Bases)', null],
      ['read-play', 'Relecture de la pièce', null],
      ['presence-table', 'Tableau de présence', null],
      ['role-casting', 'Répartition des rôles', null],
      ['rename-character', 'Renommer un personnage…', null],
      ['character-sheet', 'Fiche du personnage…', null],
      ['complete-character-sheets', 'Créer et compléter les fiches personnages…', null],
      ['character-panel', 'Panneau du personnage', null],
      ['mark-relation', 'Noter un rapport…', null],
      ['add-link', 'Ajouter un lien entre personnages…', null],
      ['relation-matrix', 'Matrice des relations', null],
      ['relation-canvas', 'Carte des relations (Canvas)', null],
      ['family-tree', 'Arbre généalogique (Breadcrumbs)', null],
      ['play-coherence', 'Cohérence de la pièce', null],
      ['save-version', 'Enregistrer une version de la pièce…', null],
      ['compare-version', 'Comparer avec une version…', null],
      ['show-stats', 'Statistiques', null],
      ['split-into-files', 'Découper en actes et scènes', null],
      ['export-odt', 'Exporter en ODT…', null],
      ['export-pdf', 'Exporter en PDF…', null],
      ['export-epub', 'Exporter en EPUB…', null],
      ['export-role', 'Exporter le texte d’un rôle…', null],
      ['show-shortcuts', 'Raccourcis', null],
    ].sort(byId));
  });

  it('enregistre les dix vues', async () => {
    const { views } = await load();
    expect(views.sort()).toEqual(['theatre-casting-view', 'theatre-character-panel', 'theatre-coherence-view', 'theatre-notes-view', 'theatre-presence-view', 'theatre-reader-view', 'theatre-relation-matrix-view', 'theatre-stats-view', 'theatre-structure-view', 'theatre-version-view']);
  });

  it('les commandes de la pièce ne sont proposées que dans un fichier Markdown d’une pièce', async () => {
    const { app, command } = await load({ 'P/Pièce.md': PIECE, 'P/image.png': '', 'Courses.md': '# Courses\n\n## Marché\n' });
    const fileCommands = ['go-to-scene', 'toggle-structure', 'focus-structure', 'read-play', 'presence-table', 'role-casting', 'play-notes', 'new-carnet-sheet', 'open-carnet', 'refresh-carnet', 'complete-character-sheets', 'add-link', 'play-coherence', 'play-relations', 'open-distribution', 'relation-matrix', 'relation-canvas', 'save-version', 'compare-version', 'export-odt', 'export-pdf', 'export-epub', 'export-role'];

    expect(fileCommands.map(id => command(id).checkCallback!(true))).toEqual(fileCommands.map(() => false));
    app.workspace.activeFile = app.file('P/image.png') as never;
    expect(fileCommands.map(id => command(id).checkCallback!(true))).toEqual(fileCommands.map(() => false));
    app.workspace.activeFile = app.file('Courses.md') as never;
    expect([...fileCommands, 'split-into-files'].map(id => command(id).checkCallback!(true))).toEqual([...fileCommands, 'split-into-files'].map(() => false));
    app.workspace.activeFile = app.file('P/Pièce.md') as never;
    expect(fileCommands.map(id => command(id).checkCallback!(true))).toEqual(fileCommands.map(() => true));
  });

  it('hors des scènes : depuis une fiche, une page du carnet, un tableau Bases ou l’onglet d’une vue de la pièce', async () => {
    const { app, command } = await load({
      'H/index.md': '# Hamlet\n',
      'H/Acte I/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.',
      'H/Personnages/HAMLET.md': '# HAMLET\n',
      'H/Carnet/Fiches personnages.base': 'filters:\n',
      'Seul.md': '# Seul\n\n### Scène 1\n\n**A :** a',
      'Seul - Carnet/Répartition des rôles.md': '# Répartition des rôles\n',
    });
    const ids = ['go-to-scene', 'presence-table', 'role-casting', 'save-version', 'export-pdf', 'rename-character', 'character-sheet', 'renumber', 'new-scene'];
    const available = () => ids.filter(id => command(id).checkCallback!(true));

    app.workspace.activeFile = app.file('H/Personnages/HAMLET.md') as never;
    expect(available()).toEqual(ids);
    app.workspace.activeFile = app.file('H/Carnet/Fiches personnages.base') as never;
    expect(available()).toEqual(ids);

    // Une pièce en un seul fichier se renumérote dans l'éditeur, et n'a pas de dossier de scènes.
    app.workspace.activeFile = app.file('Seul - Carnet/Répartition des rôles.md') as never;
    expect(available()).toEqual(ids.filter(id => id !== 'renumber' && id !== 'new-scene'));
    expect(command('split-into-files').checkCallback!(true)).toBe(true);

    app.workspace.activeFile = null;
    const view = new PresenceView({ app } as never, { settings: DEFAULT_SETTINGS } as never);
    await view.setState({ file: 'H/Personnages/HAMLET.md' }, {} as never);
    app.workspace.activeView = view;
    expect(available()).toEqual(ids);
    expect(command('split-into-files').checkCallback!(true)).toBe(false);
  });

  it('« Nouvelle scène » demande un fichier actif hors de la racine du coffre', async () => {
    const { app, command } = await load({ 'Racine.md': '', 'P/Scène 1.md': '' });

    expect(command('new-scene').checkCallback!(true)).toBe(false);
    app.workspace.activeFile = app.file('Racine.md') as never;
    expect(command('new-scene').checkCallback!(true)).toBe(false);
    app.workspace.activeFile = app.file('P/Scène 1.md') as never;
    expect(command('new-scene').checkCallback!(true)).toBe(true);
  });

  it('le menu d’un dossier propose « Nouvelle pièce… » et, hors racine, « Nouvelle scène… »', async () => {
    const { app } = await load({ 'P/Scène 1.md': '' });
    const menuFor = (folder: TFolder) => {
      const menu = new Menu();
      app.workspace.trigger('file-menu', menu, folder);
      return menu.items.map(i => i.title);
    };

    expect(menuFor(app.folder('P') as never)).toEqual(['Nouvelle pièce…', 'Nouvelle scène…']);
    expect(menuFor(app.vault.getRoot() as never)).toEqual(['Nouvelle pièce…']);
  });

  it('« Comparer avec une version » sans version enregistrée le signale', async () => {
    const { app, command } = await load({ 'P/Pièce.md': PIECE });
    const { notices } = await import('../obsidian');
    app.workspace.activeFile = app.file('P/Pièce.md') as never;

    command('compare-version').checkCallback!(false);

    expect(notices.at(-1)?.message).toBe('Aucune version enregistrée pour cette pièce.');
  });

  it('complète les réglages enregistrés par les valeurs par défaut', async () => {
    vi.spyOn(Plugin.prototype, 'loadData').mockResolvedValue({ authorName: 'Ana', wordsPerMinute: 150 });
    const { plugin } = await load();
    expect(plugin.settings.authorName).toBe('Ana');
    expect(plugin.settings.wordsPerMinute).toBe(150);
    expect(plugin.settings.lint).toBe(true);
    expect(plugin.settings.savedLayouts).toEqual([]);
    expect(plugin.settings.exportSceneCast).toBeNull();
    expect(plugin.settings.exportCharacterList).toBeNull();
    expect(plugin.settings.exportCharacterOrder).toBeNull();
    expect(plugin.settings.exportDirs).toEqual({});
  });
});

describe('Fiche du personnage…', () => {
  it('depuis la page du carnet, propose les personnages de la pièce', async () => {
    const { MarkdownView } = await import('../obsidian');
    const { openMarkdownView } = await import('../obsidian/fake-editor');
    const { CharacterPickerModal } = await import('../../src/character-sheets');
    const opened = vi.spyOn(CharacterPickerModal.prototype, 'open').mockImplementation(function (this: { names?: string[] }) { /* rien */ });
    const app = FakeApp.with({
      'H/index.md': '# H\n',
      'H/Acte I/Scène 1.md': '**HAMLET :** Être.\n**OPHÉLIE :** Non.',
      'H/Carnet/Carnet.md': '# Carnet — H\n',
    });
    const commands: Command[] = [];
    vi.spyOn(Plugin.prototype, 'addCommand').mockImplementation(c => { commands.push(c as Command); return c; });
    await new TheatreWriterPlugin(app as never, { id: 'theatre-writer', version: '0' } as never).onload();
    const view = openMarkdownView(app, app.file('H/Carnet/Carnet.md') as never, '# Carnet — H\n', { active: true, mode: 'preview' });
    expect(view).toBeInstanceOf(MarkdownView);

    commands.find(c => c.id === 'character-sheet')!.checkCallback!(false);
    await vi.waitFor(() => expect(opened).toHaveBeenCalled());

    expect((opened.mock.contexts[0] as unknown as { names: string[] }).names).toEqual(['HAMLET', 'OPHÉLIE']);
  });
});

describe('plugins facultatifs', () => {
  it('« Tableau des fiches (Bases) » n’est proposée que si Bases est actif', async () => {
    const { app, command } = await load({ 'P/Pièce.md': PIECE });
    app.workspace.activeFile = app.file('P/Pièce.md') as never;

    expect(command('open-distribution').checkCallback!(true)).toBe(true);
    app.enabledCorePlugins.delete('bases');
    expect(command('open-distribution').checkCallback!(true)).toBe(false);
  });

  it('l’arbre généalogique n’est proposé que si Breadcrumbs est activé', async () => {
    const { app, command } = await load({ 'P/Pièce.md': PIECE });
    app.workspace.activeFile = app.file('P/Pièce.md') as never;
    expect(command('family-tree').checkCallback!(true)).toBe(false);

    const breadcrumbs = { settings: { edge_fields: [], edge_field_groups: [], implied_relations: { transitive: [] } }, saveSettings: async () => undefined, rebuildGraph: async () => undefined };
    Object.assign(app, { plugins: { enabledPlugins: new Set(['breadcrumbs']), getPlugin: () => breadcrumbs } });
    expect(command('family-tree').checkCallback!(true)).toBe(true);
  });
});


describe('Découper en actes et scènes', () => {
  it('demande l’accord avant de remplacer les scènes d’une pièce déjà découpée', async () => {
    const { ConfirmModal } = await import('../../src/modals/confirm-modal');
    const confirm = vi.spyOn(ConfirmModal.prototype, 'open').mockImplementation(() => { /* rien */ });
    const { app, command } = await load({ 'P.md': '---\npersonnages:\n  - A\n---\n# P\n\n### Scène 1\n\n**A :** a\n' });
    app.workspace.activeFile = app.file('P.md') as never;

    command('split-into-files').checkCallback!(false);
    await vi.waitFor(() => expect(app.paths()).toContain('P/Scène 1.md'));
    app.vault.put('P/Scène 1.md', 'retouché');
    app.workspace.activeFile = app.file('P.md') as never;
    command('split-into-files').checkCallback!(false);

    await vi.waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(app.vault.text('P/Scène 1.md')).toBe('retouché');
  });

  it('n’est proposé que sur une note Markdown', async () => {
    const { app, command } = await load({ 'Carte.canvas': '{}' });
    app.workspace.activeFile = app.file('Carte.canvas') as never;

    expect(command('split-into-files').checkCallback!(true)).toBe(false);
  });
});
