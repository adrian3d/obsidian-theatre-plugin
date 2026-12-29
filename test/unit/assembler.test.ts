import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { openMarkdownView } from '../obsidian/fake-editor';
import {
  assemblePlay, editorContent, ensureFolder, playSceneFiles, playTitle, resolvePlay,
  safeFilename, sceneBlock, sceneBlockWithMap, sideFolderPath, sortedMdFiles, sortedSubfolders,
} from '../../src/assembler';

const paths = (files: { path: string }[]) => files.map(f => f.path);

const splitPlay = () => FakeApp.with({
  'Hamlet/index.md': '---\npersonnages:\n  - HAMLET, prince\n---\n# Hamlet\n',
  'Hamlet/Acte II - La folie/Scène 1 - Le couloir.md': '### Scène 1 - Le couloir\n\n**HAMLET :** Des mots.',
  'Hamlet/Acte I - Le château/Scène 2 - La salle.md': '### Scène 2 - La salle\n\n**OPHÉLIE :** Seigneur.',
  'Hamlet/Acte I - Le château/Scène 1 - La terrasse.md': '### Scène 1 - La terrasse\n\n**HAMLET :** Être.',
  'Hamlet/Personnages/HAMLET.md': '# HAMLET',
  'Hamlet/Versions/2026-01-01 10h00 - V1.md': '---\nversion: V1\n---\n# Hamlet',
});

describe('resolvePlay', () => {
  it('traite un fichier qui porte son propre titre # comme une pièce en un seul fichier, même entouré d’autres pièces', () => {
    const app = FakeApp.with({
      'Théâtre/Hamlet.md': '# Hamlet\n\n**HAMLET :** Être.',
      'Théâtre/Phèdre.md': '# Phèdre\n\n**PHÈDRE :** Ah.',
      'Théâtre/Acte I/Scène 1.md': '**A :** a',
    });
    const file = app.file('Théâtre/Hamlet.md');

    const play = resolvePlay(app as never, file as never);

    expect(play).toEqual({ root: null, indexed: false, castFile: file, files: [file] });
  });

  it('remonte au grand-parent dont l’index.md porte un titre # : pièce indexée, scènes des actes dans l’ordre', () => {
    const app = splitPlay();

    const play = resolvePlay(app as never, app.file('Hamlet/Acte II - La folie/Scène 1 - Le couloir.md') as never);

    expect(play.root).toBe(app.folder('Hamlet') as never);
    expect(play.indexed).toBe(true);
    expect(play.castFile).toBe(app.file('Hamlet/index.md'));
    expect(paths(play.files)).toEqual([
      'Hamlet/Acte I - Le château/Scène 1 - La terrasse.md',
      'Hamlet/Acte I - Le château/Scène 2 - La salle.md',
      'Hamlet/Acte II - La folie/Scène 1 - Le couloir.md',
    ]);
  });

  it('reconnaît l’index de la pièce à sa seule distribution personnages:, sans titre', () => {
    const app = FakeApp.with({
      'Farce/index.md': '---\npersonnages:\n  - ARLEQUIN\n---\nNotes.',
      'Farce/Scène 1.md': '**ARLEQUIN :** Bonjour.',
    });

    const play = resolvePlay(app as never, app.file('Farce/Scène 1.md') as never);

    expect(play.root).toBe(app.folder('Farce') as never);
    expect(play.indexed).toBe(true);
    expect(paths(play.files)).toEqual(['Farce/Scène 1.md']);
  });

  it('résout index.md lui-même sur sa pièce, bien qu’il porte un titre #', () => {
    const app = splitPlay();

    const play = resolvePlay(app as never, app.file('Hamlet/index.md') as never);

    expect(play.root).toBe(app.folder('Hamlet') as never);
    expect(play.indexed).toBe(true);
    expect(play.files).toHaveLength(3);
  });

  it('ignore un index.md d’acte qui n’a qu’un titre ## et remonte à l’index de la pièce', () => {
    const app = FakeApp.with({
      'Pièce/index.md': '# La Pièce',
      'Pièce/Acte I/index.md': '## Acte I',
      'Pièce/Acte I/Scène 1.md': '**A :** a',
    });

    const play = resolvePlay(app as never, app.file('Pièce/Acte I/Scène 1.md') as never);

    expect(play.root).toBe(app.folder('Pièce') as never);
    expect(play.castFile).toBe(app.file('Pièce/index.md'));
    expect(paths(play.files)).toEqual(['Pièce/Acte I/Scène 1.md']);
  });

  it('devine par heuristique un dossier d’au moins deux scènes sans index : pièce non indexée, sans distribution', () => {
    const app = FakeApp.with({
      'Brouillon/Scène 2.md': '**B :** b',
      'Brouillon/Scène 10.md': '**C :** c',
      'Brouillon/Scène 1.md': '**A :** a',
    });

    const play = resolvePlay(app as never, app.file('Brouillon/Scène 2.md') as never);

    expect(play.root).toBe(app.folder('Brouillon') as never);
    expect(play.indexed).toBe(false);
    expect(play.castFile).toBeNull();
    expect(paths(play.files)).toEqual(['Brouillon/Scène 1.md', 'Brouillon/Scène 2.md', 'Brouillon/Scène 10.md']);
  });

  it('prend comme distribution un index.md sans titre ni personnages: d’un dossier deviné par heuristique', () => {
    const app = FakeApp.with({
      'Brouillon/index.md': 'Des notes.',
      'Brouillon/Scène 1.md': '**A :** a',
      'Brouillon/Scène 2.md': '**B :** b',
    });

    const play = resolvePlay(app as never, app.file('Brouillon/Scène 1.md') as never);

    expect(play.indexed).toBe(false);
    expect(play.castFile).toBe(app.file('Brouillon/index.md'));
  });

  it('devine le grand-parent quand le dossier de la scène n’en contient qu’une', () => {
    const app = FakeApp.with({ 'Pièce/Acte I/Scène 1.md': '**A :** a' });

    const play = resolvePlay(app as never, app.file('Pièce/Acte I/Scène 1.md') as never);

    expect(play.root).toBe(app.folder('Pièce') as never);
    expect(play.indexed).toBe(false);
  });

  it('laisse seul un fichier isolé dans son dossier', () => {
    const app = FakeApp.with({ 'Notes/Idée.md': '**A :** a' });
    const file = app.file('Notes/Idée.md');

    expect(resolvePlay(app as never, file as never)).toEqual({ root: null, indexed: false, castFile: file, files: [file] });
  });

  it('ne prend jamais la racine du coffre pour une pièce', () => {
    const app = FakeApp.with({ 'Scène 1.md': '**A :** a', 'Scène 2.md': '**B :** b' });
    const file = app.file('Scène 1.md');

    expect(resolvePlay(app as never, file as never).root).toBeNull();
  });

  it('renonce à l’heuristique au-delà de 300 fichiers, sans essayer le grand-parent', () => {
    const files: Record<string, string> = {};
    for (let i = 1; i <= 301; i++) files[`Archives/Notes/Note ${i}.md`] = 'x';
    const app = FakeApp.with(files);
    const file = app.file('Archives/Notes/Note 1.md');

    expect(resolvePlay(app as never, file as never).root).toBeNull();
  });

  it('accepte exactement 300 fichiers', () => {
    const files: Record<string, string> = {};
    for (let i = 1; i <= 300; i++) files[`Notes/Note ${i}.md`] = 'x';
    const app = FakeApp.with(files);

    expect(resolvePlay(app as never, app.file('Notes/Note 1.md') as never).files).toHaveLength(300);
  });
});

describe('dossiers et fichiers de la pièce', () => {
  it('écarte les dossiers annexes Personnages et Versions, et « X - Personnages », et trie les actes numériquement', () => {
    const app = FakeApp.with({
      'P/Acte 10/a.md': '', 'P/Acte 2/a.md': '', 'P/Personnages/a.md': '', 'P/Versions/a.md': '',
      'P/Hamlet - Personnages/a.md': '', 'P/Hamlet - Versions/a.md': '', 'P/Mes Personnages/a.md': '',
    });

    expect(sortedSubfolders(app.folder('P') as never).map(f => f.name)).toEqual(['Acte 2', 'Acte 10', 'Mes Personnages']);
  });

  it('ne garde que les .md hors index.md, triés numériquement sans tenir compte de la casse', () => {
    const app = FakeApp.with({
      'P/scène 10.md': '', 'P/Scène 9.md': '', 'P/index.md': '', 'P/image.png': '', 'P/Scène 1.md': '',
    });

    expect(sortedMdFiles(app.folder('P') as never).map(f => f.name)).toEqual(['Scène 1.md', 'Scène 9.md', 'scène 10.md']);
  });

  it('place les fichiers à la racine de la pièce (le prologue) avant les scènes des actes', () => {
    const app = FakeApp.with({
      'P/Prologue.md': '', 'P/Acte I/Scène 1.md': '', 'P/Acte II/Scène 1.md': '',
    });

    expect(paths(playSceneFiles(app.folder('P') as never))).toEqual(['P/Prologue.md', 'P/Acte I/Scène 1.md', 'P/Acte II/Scène 1.md']);
  });

  it('assemble un acte sans scènes depuis le texte de son index.md, à sa place parmi les actes', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n',
      'P/Acte I/Scène 1.md': '### Scène 1\n\n**A :** a',
      'P/Épilogue/index.md': '## Épilogue\n\n*Rideau.*',
    });

    expect(await assemblePlay(app as never, app.folder('P') as never))
      .toBe('# P\n\n## Acte I\n\n### Scène 1\n\n**A :** a\n\n## Épilogue\n\n*Rideau.*');
  });

  it('range les annexes dans la pièce découpée, ou à côté du fichier unique', () => {
    const app = FakeApp.with({ 'Théâtre/Hamlet.md': '# Hamlet', 'Phèdre.md': '# Phèdre' });
    const hamlet = resolvePlay(app as never, app.file('Théâtre/Hamlet.md') as never);
    const phedre = resolvePlay(app as never, app.file('Phèdre.md') as never);
    const splitApp = splitPlay();
    const split  = resolvePlay(splitApp as never, splitApp.file('Hamlet/index.md') as never);

    expect(sideFolderPath(hamlet, 'Versions')).toBe('Théâtre/Hamlet - Versions');
    expect(sideFolderPath(phedre, 'Personnages')).toBe('Phèdre - Personnages');
    expect(sideFolderPath(split, 'Personnages')).toBe('Hamlet/Personnages');
  });

  it('remplace par un tiret les caractères interdits d’un nom de fichier', () => {
    expect(safeFilename(' Roméo : Juliette / [acte] #2? ')).toBe('Roméo - Juliette - -acte- -2-');
  });

  it('crée un dossier absent et laisse un dossier existant', async () => {
    const app = FakeApp.with({ 'P/a.md': '' });

    await ensureFolder(app as never, 'P');
    await ensureFolder(app as never, 'P/Versions');

    expect(app.folder('P/Versions').children).toEqual([]);
  });
});

describe('editorContent', () => {
  it('lit le disque (null) quand aucun éditeur n’est ouvert sur le fichier', () => {
    const app = FakeApp.with({ 'a.md': 'disque', 'b.md': 'autre' });
    openMarkdownView(app, app.file('b.md'), 'éditeur de b', { active: true });

    expect(editorContent(app as never, app.file('a.md') as never)).toBeNull();
  });

  it('préfère l’onglet actif à un autre onglet en édition sur le même fichier', () => {
    const app = FakeApp.with({ 'a.md': 'disque' });
    openMarkdownView(app, app.file('a.md'), 'premier onglet');
    openMarkdownView(app, app.file('a.md'), 'onglet actif', { active: true });

    expect(editorContent(app as never, app.file('a.md') as never)).toBe('onglet actif');
  });

  it('prend le premier onglet en édition quand l’actif est en mode lecture', () => {
    const app = FakeApp.with({ 'a.md': 'disque' });
    openMarkdownView(app, app.file('a.md'), 'lecture périmée', { mode: 'preview', active: true });
    openMarkdownView(app, app.file('a.md'), 'en édition');

    expect(editorContent(app as never, app.file('a.md') as never)).toBe('en édition');
  });

  it('ignore un onglet ouvert seulement en mode lecture', () => {
    const app = FakeApp.with({ 'a.md': 'disque' });
    openMarkdownView(app, app.file('a.md'), 'lecture', { mode: 'preview', active: true });

    expect(editorContent(app as never, app.file('a.md') as never)).toBeNull();
  });
});

describe('assemblage', () => {
  it('prend le titre # de l’index, sinon le nom du dossier', async () => {
    const app = FakeApp.with({ 'A/index.md': '---\nx: 1\n---\n## Pas un titre\n# Le Titre  \n', 'B/index.md': 'rien', 'C/s.md': '' });

    expect(await playTitle(app as never, app.folder('A') as never)).toBe('Le Titre');
    expect(await playTitle(app as never, app.folder('B') as never)).toBe('B');
    expect(await playTitle(app as never, app.folder('C') as never)).toBe('C');
  });

  it('assemble la pièce par scan physique : prologue à la racine, actes triés, scènes sans frontmatter, annexes et actes vides écartés', async () => {
    const app = FakeApp.with({
      'P/index.md': '# La Pièce\n\n## Acte I\n\n- [[Scène fantôme]]\n',
      'P/Acte II/Scène 1.md': '---\nstatut: brouillon\n---\n**B :** Deux.\n',
      'P/Acte I/index.md': '## Acte I - L’exposition',
      'P/Acte I/Scène 2 - Suite.md': '**A :** Encore.',
      'P/Acte I/Scène 1 - Début.md': '### Scène 1 - Début\n\n**A :** Un.',
      'P/Acte III/notes.txt': 'pas une scène',
      'P/Versions/v.md': '# Ancienne version',
      'P/Prologue.md': '*Le rideau se lève.*',
    });

    const text = await assemblePlay(app as never, app.folder('P') as never);

    expect(text).toBe([
      '# La Pièce',
      '',
      '### Prologue',
      '',
      '*Le rideau se lève.*',
      '',
      '## Acte I - L’exposition',
      '',
      '### Scène 1 - Début',
      '',
      '**A :** Un.',
      '',
      '### Scène 2 - Suite',
      '',
      '**A :** Encore.',
      '',
      '## Acte II',
      '',
      '### Scène 1',
      '',
      '**B :** Deux.',
    ].join('\n'));
  });

  it('précède une scène sans titre de ### suivi du nom du fichier, mais garde un titre # à ### existant', async () => {
    const app = FakeApp.with({ 'P/Sans titre.md': '\n\n**A :** a\n\n', 'P/Avec.md': '## Acte\n**A :** a' });

    expect(await sceneBlock(app as never, app.file('P/Sans titre.md') as never)).toBe('### Sans titre\n\n**A :** a\n\n');
    expect(await sceneBlock(app as never, app.file('P/Avec.md') as never)).toBe('## Acte\n**A :** a\n\n');
  });

  it('associe chaque ligne du bloc à sa ligne dans le fichier source', async () => {
    const app = FakeApp.with({
      'P/Sans titre.md': '\n\n**A :** a\n\n',
      'P/Avec.md': '## Acte\n**A :** a',
      'P/Frontmatter.md': '---\nexport: true\n---\n\n**A :** a',
    });

    expect((await sceneBlockWithMap(app as never, app.file('P/Sans titre.md') as never)).lines)
      .toEqual([null, null, 2, null, null]);
    expect((await sceneBlockWithMap(app as never, app.file('P/Avec.md') as never)).lines)
      .toEqual([0, 1, null, null]);
    expect((await sceneBlockWithMap(app as never, app.file('P/Frontmatter.md') as never)).lines)
      .toEqual([null, null, 4, null, null]);
  });
});

describe('fichiers hors pièce (export: false)', () => {
  const play = () => FakeApp.with({
    'P/index.md': '# P\n',
    'P/Acte I/Scène 1.md': '### Scène 1\n\n**A :** Oui.',
    'P/Acte I/Scène 2 - coupée.md': '---\nexport: false\n---\n### Scène 2 - coupée\n\n**B :** Brouillon.',
    'P/Acte I/Notes d’acte.md': '---\nexport: false\n---\nIdées pour l’acte.',
    'P/Acte II/Scène 1.md': '### Scène 1\n\n**A :** Non.',
  });

  it('ne sont pas des scènes de la pièce', () => {
    const app = play();
    expect(paths(resolvePlay(app as never, app.file('P/Acte I/Scène 1.md') as never).files))
      .toEqual(['P/Acte I/Scène 1.md', 'P/Acte II/Scène 1.md']);
  });

  it('ne sont pas assemblés, donc ni exportés ni comptés', async () => {
    const app = play();
    expect(await assemblePlay(app as never, app.folder('P') as never))
      .toBe('# P\n\n## Acte I\n\n### Scène 1\n\n**A :** Oui.\n\n## Acte II\n\n### Scène 1\n\n**A :** Non.');
  });

  it('un acte dont toutes les scènes sont hors pièce n’apparaît pas', async () => {
    const app = FakeApp.with({
      'P/index.md': '# P\n',
      'P/Acte I/Scène 1.md': '### Scène 1\n\n**A :** Oui.',
      'P/Acte II/Brouillon.md': '---\nexport: false\n---\n### Scène 1\n\n**B :** Non.',
    });
    expect(await assemblePlay(app as never, app.folder('P') as never)).toBe('# P\n\n## Acte I\n\n### Scène 1\n\n**A :** Oui.');
  });

  it('« export: true » ou une autre valeur ne change rien', () => {
    const app = FakeApp.with({ 'P/index.md': '# P\n', 'P/Scène 1.md': '---\nexport: true\n---\n**A :** a', 'P/Scène 2.md': '---\nexport: oui\n---\n**A :** b' });
    expect(paths(resolvePlay(app as never, app.file('P/Scène 1.md') as never).files)).toEqual(['P/Scène 1.md', 'P/Scène 2.md']);
  });
});
