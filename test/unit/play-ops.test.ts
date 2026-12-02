import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { openMarkdownView } from '../obsidian/fake-editor';
import {
  makeRoomAfter, numberedScenes, renameCharacterInPlay, renumberSplitScenes, saveOpenViews, syncPlayIndex,
} from '../../src/play-ops';
import { DEFAULT_SETTINGS, type TheatreSettings } from '../../src/types';

const renames = (app: FakeApp) => {
  const log: string[] = [];
  app.vault.on('rename', (file, oldPath) => log.push(`${oldPath} → ${(file as { path: string }).path}`));
  return log;
};

describe('syncPlayIndex', () => {
  it('remplace la liste de liens de chaque acte à sa place, ajoute l’acte manquant et garde le reste de l’index', async () => {
    const app = FakeApp.with({
      'Hamlet/index.md': [
        '---', 'personnages:', '  - HAMLET', '---',
        '# Hamlet', '', 'Une note libre.', '',
        '## Acte I - Le château', '',
        '- [[Scène 9 - Ancienne]]',
        '- [[Notes de mise en scène]]', '',
        'Texte de l’acte I.', '',
      ].join('\n'),
      'Hamlet/Acte I - Le château/Scène 2 - La salle.md': '',
      'Hamlet/Acte I - Le château/Scène 1 - La terrasse.md': '',
      'Hamlet/Acte II - La folie/Scène 1 - Le couloir.md': '',
      'Hamlet/Personnages/HAMLET.md': '',
      'Notes/Notes de mise en scène.md': '',
    });

    await syncPlayIndex(app as never, app.folder('Hamlet') as never);

    expect(app.vault.text('Hamlet/index.md')).toBe([
      '---', 'personnages:', '  - HAMLET', '---',
      '# Hamlet', '', 'Une note libre.', '',
      '## Acte I - Le château', '',
      '- [[Scène 1 - La terrasse]]',
      '- [[Scène 2 - La salle]]', '',
      '- [[Notes de mise en scène]]', '',
      'Texte de l’acte I.', '',
      '## Acte II - La folie', '',
      '- [[Scène 1 - Le couloir]]', '',
    ].join('\n'));
  });

  it('liste les scènes d’une pièce sans actes sous le titre', async () => {
    const app = FakeApp.with({
      'Farce/index.md': '# La Farce\n',
      'Farce/Scène 2.md': '',
      'Farce/Scène 1.md': '',
    });

    await syncPlayIndex(app as never, app.folder('Farce') as never);

    expect(app.vault.text('Farce/index.md')).toBe('# La Farce\n\n- [[Scène 1]]\n- [[Scène 2]]\n');
  });

  it('écrit un lien avec alias quand le nom de la scène existe ailleurs dans le coffre', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n\n## Acte I\n\n- [[Scène 1]]\n\n## Acte II\n',
      'P/Acte I/Scène 1.md': '',
      'P/Acte II/Scène 1.md': '',
    });

    await syncPlayIndex(app as never, app.folder('P') as never);

    expect(app.vault.text('P/index.md')).toBe([
      '# P', '',
      '## Acte I', '', '- [[P/Acte I/Scène 1|Scène 1]]', '',
      '## Acte II', '', '- [[P/Acte II/Scène 1|Scène 1]]', '',
    ].join('\n'));
  });

  it('n’écrit rien quand l’index est déjà à jour', async () => {
    const app = FakeApp.with({ 'P/index.md': '# P\n\n- [[Scène 1]]\n', 'P/Scène 1.md': '' });
    const modify = vi.spyOn(app.vault, 'modify');

    await syncPlayIndex(app as never, app.folder('P') as never);

    expect(modify).not.toHaveBeenCalled();
  });

  it('ne fait rien sans index.md', async () => {
    const app = FakeApp.with({ 'P/Scène 1.md': '' });

    await syncPlayIndex(app as never, app.folder('P') as never);

    expect(app.paths()).toEqual(['P/Scène 1.md']);
  });
});

describe('renumberSplitScenes', () => {
  beforeEach(() => { vi.spyOn(Date, 'now').mockReturnValue(1234); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('renumérote chaque acte à partir de 1, fichiers et titres ###, puis régénère l’index', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n\n## Acte I\n\n- [[Scène 1 - Ouverture]]\n',
      'P/Acte I/Scène 1 - Ouverture.md': '### Scène 1 - Ouverture\n\n**A :** a',
      'P/Acte I/Scène 2 - Duel.md': '### Scène 5 - Duel\n\n**B :** b',
      'P/Acte I/Scène 2b - Intermède.md': '---\nx: 1\n---\n### Scène 2b - Intermède\n\n**C :** c',
      'P/Acte I/Scène 3 - Final.md': '### Scène 3 - Final',
      'P/Acte I/Notes.md': 'non numérotée',
      'P/Acte II/Scène 4 - Retour.md': '### Scène IV - Retour',
    });

    const changed = await renumberSplitScenes(app as never, app.folder('P') as never);

    expect(changed).toBe(4);
    expect(app.paths()).toEqual([
      'P/Acte I/Notes.md',
      'P/Acte I/Scène 1 - Ouverture.md',
      'P/Acte I/Scène 2 - Duel.md',
      'P/Acte I/Scène 3 - Intermède.md',
      'P/Acte I/Scène 4 - Final.md',
      'P/Acte II/Scène 1 - Retour.md',
      'P/index.md',
    ]);
    expect(app.vault.text('P/Acte I/Scène 2 - Duel.md')).toBe('### Scène 2 - Duel\n\n**B :** b');
    expect(app.vault.text('P/Acte I/Scène 3 - Intermède.md')).toBe('---\nx: 1\n---\n### Scène 3 - Intermède\n\n**C :** c');
    expect(app.vault.text('P/Acte I/Scène 4 - Final.md')).toBe('### Scène 4 - Final');
    expect(app.vault.text('P/Acte II/Scène 1 - Retour.md')).toBe('### Scène I - Retour');
    expect(app.vault.text('P/index.md')).toBe([
      '# P', '',
      '## Acte I', '',
      '- [[Notes]]',
      '- [[Scène 1 - Ouverture]]',
      '- [[Scène 2 - Duel]]',
      '- [[Scène 3 - Intermède]]',
      '- [[Scène 4 - Final]]', '',
      '## Acte II', '',
      '- [[Scène 1 - Retour]]', '',
    ].join('\n'));
  });

  it('renomme en deux temps par des noms temporaires, ce qui permet de décaler sur un nom encore occupé', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n',
      'P/Scène 2.md': 'deux',
      'P/Scène 3.md': 'trois',
    });
    const log = renames(app);

    await renumberSplitScenes(app as never, app.folder('P') as never);

    expect(log).toEqual([
      'P/Scène 2.md → P/~renumerotation-1234-0.md',
      'P/Scène 3.md → P/~renumerotation-1234-1.md',
      'P/~renumerotation-1234-0.md → P/Scène 1.md',
      'P/~renumerotation-1234-1.md → P/Scène 2.md',
    ]);
    expect(app.vault.text('P/Scène 1.md')).toBe('deux');
    expect(app.vault.text('P/Scène 2.md')).toBe('trois');
  });

  it('passe par fileManager.renameFile quand la mise à jour automatique des liens est activée', async () => {
    const app = FakeApp.with({ 'P/index.md': '# P\n', 'P/Scène 2.md': '' });
    app.vault.config.alwaysUpdateLinks = true;
    const renameFile = vi.spyOn(app.fileManager, 'renameFile');
    const vaultRename = vi.spyOn(app.vault, 'rename');

    await renumberSplitScenes(app as never, app.folder('P') as never);

    expect(renameFile).toHaveBeenCalledTimes(2);
    expect(vaultRename).toHaveBeenCalledTimes(2);
    expect(app.paths()).toEqual(['P/Scène 1.md', 'P/index.md']);
  });

  it('refuse tout le lot sans rien écrire si une cible est occupée par autre chose qu’une scène renommée', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n',
      'P/Scène 1 - A.md': '### Scène 7 - A',
      'P/Scène 3 - B.md': '### Scène 3 - B',
      'P/Scène 2 - B.md/pièce jointe.png': '',
    });

    await expect(renumberSplitScenes(app as never, app.folder('P') as never))
      .rejects.toThrow('« Scène 2 - B » existe déjà : renumérotation annulée, aucun fichier modifié.');
    expect(app.vault.text('P/Scène 1 - A.md')).toBe('### Scène 7 - A');
    expect(app.paths()).toContain('P/Scène 3 - B.md');
  });

  it('ne régénère pas l’index quand rien ne change', async () => {
    const app = FakeApp.with({ 'P/index.md': '# P\n\nliste périmée\n', 'P/Scène 1.md': '### Scène 1' });

    expect(await renumberSplitScenes(app as never, app.folder('P') as never)).toBe(0);
    expect(app.vault.text('P/index.md')).toBe('# P\n\nliste périmée\n');
  });

  it('enregistre d’abord les éditeurs ouverts sur les scènes', async () => {
    const app = FakeApp.with({ 'P/index.md': '# P\n', 'P/Scène 2.md': '', 'Autre.md': '' });
    const scene = openMarkdownView(app, app.file('P/Scène 2.md'), '');
    const other = openMarkdownView(app, app.file('Autre.md'), '');

    await renumberSplitScenes(app as never, app.folder('P') as never);

    expect(scene.saves).toBe(1);
    expect(other.saves).toBe(0);
  });
});

describe('makeRoomAfter', () => {
  it('libère le numéro qui suit la scène donnée et le renvoie, sans toucher à l’index', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n',
      'P/Scène 1 - A.md': '### Scène 1 - A',
      'P/Scène 2 - B.md': '### Scène 2 - B',
      'P/Scène 3 - C.md': '### Scène 3 - C',
    });

    const free = await makeRoomAfter(app as never, app.folder('P') as never, app.file('P/Scène 1 - A.md') as never);

    expect(free).toBe(2);
    expect(app.paths()).toEqual(['P/Scène 1 - A.md', 'P/Scène 3 - B.md', 'P/Scène 4 - C.md', 'P/index.md']);
    expect(app.vault.text('P/Scène 3 - B.md')).toBe('### Scène 3 - B');
    expect(app.vault.text('P/index.md')).toBe('# P\n');
  });

  it('après la dernière scène, ne déplace rien et renvoie le numéro suivant', async () => {
    const app = FakeApp.with({ 'P/Scène 1.md': '', 'P/Scène 2.md': '' });

    expect(await makeRoomAfter(app as never, app.folder('P') as never, app.file('P/Scène 2.md') as never)).toBe(3);
    expect(app.paths()).toEqual(['P/Scène 1.md', 'P/Scène 2.md']);
  });

  it('après un fichier non numéroté rangé avant les scènes (« Notes »), libère le numéro 1', async () => {
    const app = FakeApp.with({ 'P/Scène 1.md': '', 'P/Notes.md': '' });

    const free = await makeRoomAfter(app as never, app.folder('P') as never, app.file('P/Notes.md') as never);

    expect(free).toBe(1);
    expect(app.paths()).toEqual(['P/Notes.md', 'P/Scène 2.md']);
  });

  it('après un fichier non numéroté rangé après les scènes (« Zéphyr »), prend le numéro suivant sans rien décaler', async () => {
    const app = FakeApp.with({ 'P/Scène 1.md': '', 'P/Scène 2.md': '', 'P/Zéphyr.md': '' });

    const free = await makeRoomAfter(app as never, app.folder('P') as never, app.file('P/Zéphyr.md') as never);

    expect(free).toBe(3);
    expect(app.paths()).toEqual(['P/Scène 1.md', 'P/Scène 2.md', 'P/Zéphyr.md']);
  });

  it('ne compte que les fichiers dont le nom porte un numéro de scène', () => {
    const app = FakeApp.with({ 'P/Scène 2.md': '', 'P/Prologue.md': '', 'P/scene iv - x.md': '', 'P/index.md': '' });

    expect(numberedScenes(app.folder('P') as never).map(f => f.name)).toEqual(['Scène 2.md', 'scene iv - x.md']);
  });
});

describe('renameCharacterInPlay', () => {
  const settings = (characters: string[]): TheatreSettings => ({ ...DEFAULT_SETTINGS, characters });

  const play = () => FakeApp.with({
    'Hamlet/index.md': '---\npersonnages:\n  - HAMLET, prince de Danemark\n  - OPHÉLIE\n---\n# Hamlet\n\nHAMLET hésite.\n',
    'Hamlet/Acte I/Scène 1.md': '**HAMLET :** Être.\n**OPHÉLIE :** Ô HAMLET, HAMLETTE !\n',
    'Hamlet/Acte I/Scène 2.md': '**OPHÉLIE :** Seule.\n',
    'Ailleurs/Note.md': '**HAMLET :** hors pièce\n',
  });

  it('renomme étiquettes, mentions, distribution du frontmatter et personnages des réglages', async () => {
    const app = play();
    const s = settings(['HAMLET', 'Hamlet', 'HORATIO']);

    const summary = await renameCharacterInPlay(app as never, s, app.file('Hamlet/Acte I/Scène 2.md') as never, 'HAMLET', 'LE PRINCE', true);

    expect(summary).toEqual({ labels: 1, mentions: 2, markers: 0, files: 2, sheet: null });
    expect(app.vault.text('Hamlet/Acte I/Scène 1.md')).toBe('**LE PRINCE :** Être.\n**OPHÉLIE :** Ô LE PRINCE, HAMLETTE !\n');
    expect(app.vault.text('Hamlet/Acte I/Scène 2.md')).toBe('**OPHÉLIE :** Seule.\n');
    expect(app.vault.text('Ailleurs/Note.md')).toBe('**HAMLET :** hors pièce\n');
    expect(app.metadataCache.getFileCache(app.file('Hamlet/index.md'))?.frontmatter)
      .toEqual({ personnages: ['LE PRINCE, prince de Danemark', 'OPHÉLIE'] });
    expect(app.vault.text('Hamlet/index.md')).toMatch(/\n# Hamlet\n\nLE PRINCE hésite\.\n$/);
    expect(s.characters).toEqual(['LE PRINCE', 'HORATIO']);
  });

  it('corrige la casse d’un nom mal saisi sans le retirer de la distribution : « Hamlet » → « HAMLET »', async () => {
    const app = FakeApp.with({
      'P/index.md': '---\npersonnages:\n  - Hamlet, prince\n  - OPHÉLIE\n---\n# P\n',
      'P/Acte I/Scène 1.md': '**Hamlet :** Être.\n**OPHÉLIE :** Non.\n',
    });

    await renameCharacterInPlay(app as never, settings([]), app.file('P/Acte I/Scène 1.md') as never, 'Hamlet', 'HAMLET', false);

    expect(app.metadataCache.getFileCache(app.file('P/index.md'))?.frontmatter)
      .toEqual({ personnages: ['HAMLET, prince', 'OPHÉLIE'] });
    expect(app.vault.text('P/Acte I/Scène 1.md')).toBe('**HAMLET :** Être.\n**OPHÉLIE :** Non.\n');
  });

  it('renomme la fiche du personnage : fichier, titre, propriété, et les liens des autres fiches et du carnet', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n',
      'P/Acte I/Scène 1.md': '**HAMLET :** Être.\n\n> [!relation] OPHÉLIE → HAMLET : amour',
      'P/Personnages/HAMLET.md': '---\npersonnage: HAMLET\n---\n# HAMLET\n\nMes notes.',
      'P/Personnages/OPHÉLIE.md': '---\nrelations:\n  - "[[HAMLET]]"\n---\n# OPHÉLIE\n\n- [[HAMLET]] (amour) : tout.\n- [[HAMLET|le prince]]',
      'P/Carnet/Carnet.md': '## Personnages\n\n- [[HAMLET]]\n- [[HAMLETTE]]\n',
    });

    const summary = await renameCharacterInPlay(app as never, settings([]), app.file('P/Acte I/Scène 1.md') as never, 'HAMLET', 'LE PRINCE', false);

    expect(summary).toMatchObject({ labels: 1, markers: 1, sheet: 'renamed' });
    expect(app.paths()).toContain('P/Personnages/LE PRINCE.md');
    expect(app.paths()).not.toContain('P/Personnages/HAMLET.md');
    expect(app.vault.text('P/Personnages/LE PRINCE.md')).toBe('---\npersonnage: LE PRINCE\n---\n# LE PRINCE\n\nMes notes.');
    expect(app.vault.text('P/Personnages/OPHÉLIE.md')).toBe('---\nrelations:\n  - "[[LE PRINCE]]"\n---\n# OPHÉLIE\n\n- [[LE PRINCE]] (amour) : tout.\n- [[LE PRINCE|le prince]]');
    expect(app.vault.text('P/Carnet/Carnet.md')).toBe('## Personnages\n\n- [[LE PRINCE]]\n- [[HAMLETTE]]\n');
    expect(app.vault.text('P/Acte I/Scène 1.md')).toBe('**LE PRINCE :** Être.\n\n> [!relation] OPHÉLIE → LE PRINCE : amour');
  });

  it('fusionne la fiche dans celle du nom existant, sans rien perdre', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n',
      'P/Scène 1.md': '**HAMLE :** Être.\n**HAMLET :** Ou ne pas être.',
      'P/Personnages/HAMLE.md': '---\npersonnage: HAMLE\n---\n# HAMLE\n\nUne idée.',
      'P/Personnages/HAMLET.md': '# HAMLET\n\nMes notes.',
    });

    const summary = await renameCharacterInPlay(app as never, settings([]), app.file('P/Scène 1.md') as never, 'HAMLE', 'HAMLET', false);

    expect(summary.sheet).toBe('merged');
    expect(app.paths()).not.toContain('P/Personnages/HAMLE.md');
    expect(app.vault.text('P/Personnages/HAMLET.md')).toBe('# HAMLET\n\nMes notes.\n\n## Repris de la fiche HAMLE\n\nUne idée.\n');
  });

  it('sans fiche, ne crée rien', async () => {
    const app = FakeApp.with({ 'P/index.md': '# P\n', 'P/Scène 1.md': '**A :** a' });
    const summary = await renameCharacterInPlay(app as never, settings([]), app.file('P/Scène 1.md') as never, 'A', 'B', false);
    expect(summary.sheet).toBeNull();
    expect(app.paths().some(p => p.includes('Personnages'))).toBe(false);
  });

  it('ne renomme que les étiquettes sans « aussi dans le texte »', async () => {
    const app = play();

    const summary = await renameCharacterInPlay(app as never, settings([]), app.file('Hamlet/Acte I/Scène 1.md') as never, 'HAMLET', 'LE PRINCE', false);

    expect(summary).toEqual({ labels: 1, mentions: 0, markers: 0, files: 1, sheet: null });
    expect(app.vault.text('Hamlet/Acte I/Scène 1.md')).toBe('**LE PRINCE :** Être.\n**OPHÉLIE :** Ô HAMLET, HAMLETTE !\n');
    expect(app.metadataCache.getFileCache(app.file('Hamlet/index.md'))?.frontmatter)
      .toEqual({ personnages: ['LE PRINCE, prince de Danemark', 'OPHÉLIE'] });
  });

  it('laisse le frontmatter intact quand la distribution ne déclare pas le personnage', async () => {
    const app = play();
    const before = app.vault.text('Hamlet/index.md');
    const s = settings(['OPHÉLIE']);

    const summary = await renameCharacterInPlay(app as never, s, app.file('Hamlet/Acte I/Scène 1.md') as never, 'POLONIUS', 'POLONIUS LE VIEUX', true);

    expect(summary).toEqual({ labels: 0, mentions: 0, markers: 0, files: 0, sheet: null });
    expect(app.vault.text('Hamlet/index.md')).toBe(before);
    expect(s.characters).toEqual(['OPHÉLIE']);
  });

  it('dans une pièce en un seul fichier, renomme le fichier et sa propre distribution en table', async () => {
    const app = FakeApp.with({
      'Farce.md': '---\npersonnages:\n  ARLEQUIN: valet\n  COLOMBINE: servante\n---\n# Farce\n\n**ARLEQUIN :** Hé !\n',
    });

    const summary = await renameCharacterInPlay(app as never, settings([]), app.file('Farce.md') as never, 'ARLEQUIN', 'SCAPIN', false);

    expect(summary).toEqual({ labels: 1, mentions: 0, markers: 0, files: 1, sheet: null });
    expect(app.metadataCache.getFileCache(app.file('Farce.md'))?.frontmatter)
      .toEqual({ personnages: { SCAPIN: 'valet', COLOMBINE: 'servante' } });
    expect(app.vault.text('Farce.md')).toMatch(/\n# Farce\n\n\*\*SCAPIN :\*\* Hé !\n$/);
  });

  it('enregistre d’abord les éditeurs ouverts sur la pièce', async () => {
    const app = play();
    const index = openMarkdownView(app, app.file('Hamlet/index.md'), '');
    const elsewhere = openMarkdownView(app, app.file('Ailleurs/Note.md'), '');

    await renameCharacterInPlay(app as never, settings([]), app.file('Hamlet/Acte I/Scène 1.md') as never, 'X', 'Y', false);

    expect(index.saves).toBe(1);
    expect(elsewhere.saves).toBe(0);
  });

  it('saveOpenViews n’enregistre que les onglets ouverts sur les fichiers donnés', async () => {
    const app = FakeApp.with({ 'a.md': '', 'b.md': '' });
    const a = openMarkdownView(app, app.file('a.md'), '');
    const b = openMarkdownView(app, app.file('b.md'), '', { mode: 'preview' });

    await saveOpenViews(app as never, [app.file('a.md') as never, app.file('b.md') as never]);

    expect([a.saves, b.saves]).toEqual([1, 1]);
  });
});
