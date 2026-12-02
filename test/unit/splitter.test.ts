import { beforeEach, describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { notices } from '../obsidian/index';
import { splitPlayIntoFiles } from '../../src/splitter';
import { assemblePlay } from '../../src/assembler';

const HAMLET = [
  '---', 'personnages:', '  - HAMLET, prince', '---',
  '# Hamlet', '', 'Préface.', '',
  '## Acte I - Le château', '', '*Nuit.*', '',
  '### Scène 1 - La terrasse', '', '**HAMLET :** Être.', '',
  '### Scène 2 - La salle', '', '**OPHÉLIE :** Ou ne pas être.', '',
  '## Acte II - La folie', '',
  '### Scène 1 - Le couloir', '', '**HAMLET :** Des mots.', '',
].join('\n');

const split = async (files: Record<string, string>, path: string) => {
  const app = FakeApp.with(files);
  await splitPlayIntoFiles(app as never, app.file(path) as never);
  return app;
};

describe('splitPlayIntoFiles', () => {
  beforeEach(() => { notices.length = 0; });

  it('découpe une pièce en actes et scènes à côté du fichier, avec un seul index.md à la racine', async () => {
    const app = await split({ 'Théâtre/Hamlet.md': HAMLET }, 'Théâtre/Hamlet.md');

    expect(app.paths()).toEqual([
      'Théâtre/Hamlet.md',
      'Théâtre/Hamlet/Acte I - Le château/Scène 1 - La terrasse.md',
      'Théâtre/Hamlet/Acte I - Le château/Scène 2 - La salle.md',
      'Théâtre/Hamlet/Acte II - La folie/Scène 1 - Le couloir.md',
      'Théâtre/Hamlet/index.md',
    ]);
    expect(app.vault.text('Théâtre/Hamlet/index.md')).toBe([
      '---', 'personnages:', '  - HAMLET, prince', '---', '',
      '# Hamlet', '', 'Préface.', '',
      '## Acte I - Le château', '', '*Nuit.*', '',
      '- [[Scène 1 - La terrasse]]',
      '- [[Scène 2 - La salle]]', '',
      '## Acte II - La folie', '',
      '- [[Scène 1 - Le couloir]]', '',
    ].join('\n'));
    expect(app.vault.text('Théâtre/Hamlet/Acte I - Le château/Scène 1 - La terrasse.md'))
      .toBe('### Scène 1 - La terrasse\n\n**HAMLET :** Être.');
    expect(app.vault.text('Théâtre/Hamlet/Acte II - La folie/Scène 1 - Le couloir.md'))
      .toBe('### Scène 1 - Le couloir\n\n**HAMLET :** Des mots.');
    expect(app.vault.text('Théâtre/Hamlet.md')).toBe(HAMLET);
    expect(notices.map(n => n.message)).toEqual(['✅ Pièce découpée dans « Hamlet/ » (2 acte(s), 3 scène(s))']);
  });

  it('redécoupe sans erreur en réécrivant les fichiers existants', async () => {
    const app = await split({ 'Théâtre/Hamlet.md': HAMLET }, 'Théâtre/Hamlet.md');
    const first = app.vault.text('Théâtre/Hamlet/index.md');
    app.vault.put('Théâtre/Hamlet/Acte I - Le château/Scène 1 - La terrasse.md', 'modifié à la main');

    await splitPlayIntoFiles(app as never, app.file('Théâtre/Hamlet.md') as never);

    expect(app.vault.text('Théâtre/Hamlet/index.md')).toBe(first);
    expect(app.vault.text('Théâtre/Hamlet/Acte I - Le château/Scène 1 - La terrasse.md'))
      .toBe('### Scène 1 - La terrasse\n\n**HAMLET :** Être.');
  });

  it('met les scènes d’une pièce sans actes à la racine du dossier, nommé d’après le titre', async () => {
    const app = await split({
      'Farce.md': '# La Farce\n\n### Scène 1 - Début\n\n**A :** a\n\n### Scène 2 - Fin\n\n**B :** b\n',
    }, 'Farce.md');

    expect(app.paths()).toEqual(['Farce.md', 'La Farce/Scène 1 - Début.md', 'La Farce/Scène 2 - Fin.md', 'La Farce/index.md']);
    expect(app.vault.text('La Farce/index.md')).toBe('# La Farce\n\n- [[Scène 1 - Début]]\n- [[Scène 2 - Fin]]\n');
    expect(app.vault.text('La Farce/Scène 2 - Fin.md')).toBe('### Scène 2 - Fin\n\n**B :** b');
    expect(notices.map(n => n.message)).toEqual(['✅ Pièce découpée dans « La Farce/ » (0 acte(s), 2 scène(s))']);
  });

  it('prend le nom du fichier sans titre #, et nettoie un titre aux caractères interdits', async () => {
    const untitled = await split({ 'Pièces/Brouillon.md': '### Scène 1\n\n**A :** a' }, 'Pièces/Brouillon.md');
    const colon    = await split({ 'Roméo.md': '# Roméo : Juliette\n\n### Scène 1\n\n**R :** r' }, 'Roméo.md');

    expect(untitled.vault.text('Pièces/Brouillon/index.md')).toBe('# Brouillon\n\n- [[Scène 1]]\n');
    expect(colon.vault.text('Roméo - Juliette/index.md')).toBe('# Roméo : Juliette\n\n- [[Scène 1]]\n');
  });

  it('écrit un acte sans scènes dans un fichier à la racine et crée quand même son dossier vide', async () => {
    const app = await split({
      'P.md': '# P\n\n## Acte I\n\n### Scène 1\n\n**A :** a\n\n## Épilogue\n\n*Rideau.*\n',
    }, 'P.md');

    expect(app.paths()).toEqual(['P.md', 'P/Acte I/Scène 1.md', 'P/index.md', 'P/Épilogue.md']);
    expect(app.folder('P/Épilogue').children).toEqual([]);
    expect(app.vault.text('P/Épilogue.md')).toBe('## Épilogue\n\n*Rideau.*');
    // NOTE: comportement actuel discutable : le lien de l’acte sans scènes est listé sous le titre, avant les actes.
    expect(app.vault.text('P/index.md')).toBe([
      '# P', '', '- [[Épilogue]]', '',
      '## Acte I', '', '- [[Scène 1]]', '',
      '## Épilogue', '', '*Rideau.*', '',
    ].join('\n'));
  });

  it('range à la racine les scènes qui précèdent le premier acte, que l’assemblage replace après les actes', async () => {
    const app = await split({
      'P.md': '# P\n\n### Prologue\n\n**A :** avant\n\n## Acte I\n\n### Scène 1\n\n**B :** pendant\n',
    }, 'P.md');

    expect(app.paths()).toEqual(['P.md', 'P/Acte I/Scène 1.md', 'P/Prologue.md', 'P/index.md']);
    // NOTE: comportement actuel discutable : découper puis assembler déplace le prologue après l’acte I.
    expect(await assemblePlay(app as never, app.folder('P') as never)).toBe(
      '# P\n\n## Acte I\n\n### Scène 1\n\n**B :** pendant\n\n### Prologue\n\n**A :** avant',
    );
  });

  it('refuse un document sans acte ni scène, sans rien créer', async () => {
    const app = await split({ 'Note.md': '# Note\n\n**A :** a' }, 'Note.md');

    expect(app.paths()).toEqual(['Note.md']);
    expect(notices.map(n => n.message)).toEqual(['Aucun acte (##) ni scène (###) trouvé dans le document.']);
  });

  it('échoue si un fichier porte déjà le nom du dossier de la pièce', async () => {
    const app = FakeApp.with({ 'P.md': '# P\n\n### Scène 1\n', 'P': 'fichier sans extension' });

    await expect(splitPlayIntoFiles(app as never, app.file('P.md') as never)).rejects.toThrow('P existe déjà en tant que fichier.');
  });
});
