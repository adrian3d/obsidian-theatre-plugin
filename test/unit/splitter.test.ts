import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { applySplit, planSplit, splitConflicts, splitSummary, type SplitPlan, type SplitResult } from '../../src/splitter';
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

let summary = '';

const splitIn = async (app: FakeApp, path: string): Promise<{ plan: SplitPlan; result: SplitResult }> => {
  const plan = (await planSplit(app as never, app.file(path) as never))!;
  const result = await applySplit(app as never, plan);
  summary = splitSummary(plan, result);
  return { plan, result };
};

const split = async (files: Record<string, string>, path: string) => {
  const app = FakeApp.with(files);
  await splitIn(app, path);
  return app;
};

describe('découpage', () => {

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
      .toBe('**HAMLET :** Être.');
    expect(app.vault.text('Théâtre/Hamlet/Acte II - La folie/Scène 1 - Le couloir.md'))
      .toBe('**HAMLET :** Des mots.');
    expect(app.vault.text('Théâtre/Hamlet.md')).toBe(HAMLET);
    expect(summary).toBe('Pièce découpée dans « Hamlet/ » (2 actes, 3 scènes).');
  });

  it('signale les fichiers qu’un second découpage remplacerait, puis les réécrit si on le lui demande', async () => {
    const app = await split({ 'Théâtre/Hamlet.md': HAMLET }, 'Théâtre/Hamlet.md');
    const first = app.vault.text('Théâtre/Hamlet/index.md');
    app.vault.put('Théâtre/Hamlet/Acte I - Le château/Scène 1 - La terrasse.md', 'modifié à la main');

    const plan = (await planSplit(app as never, app.file('Théâtre/Hamlet.md') as never))!;
    expect(splitConflicts(app as never, plan)).toEqual([
      'Théâtre/Hamlet/Acte I - Le château/Scène 1 - La terrasse.md',
      'Théâtre/Hamlet/Acte I - Le château/Scène 2 - La salle.md',
      'Théâtre/Hamlet/Acte II - La folie/Scène 1 - Le couloir.md',
      'Théâtre/Hamlet/index.md',
    ]);
    await applySplit(app as never, plan);

    expect(app.vault.text('Théâtre/Hamlet/index.md')).toBe(first);
    expect(app.vault.text('Théâtre/Hamlet/Acte I - Le château/Scène 1 - La terrasse.md'))
      .toBe('**HAMLET :** Être.');
  });

  it('range dans la pièce ses fiches, ses versions et son carnet, et le tableau des fiches suit', async () => {
    const app = FakeApp.with({
      'Théâtre/Hamlet.md': HAMLET,
      'Théâtre/Hamlet - Personnages/HAMLET.md': '# HAMLET\n',
      'Théâtre/Hamlet - Versions/2026-01-01 10h00 - V1.md': '# Hamlet\n',
      'Théâtre/Hamlet - Carnet/Fiches personnages.base': 'filters:\n  and:\n    - file.inFolder("Théâtre/Hamlet - Personnages")\n',
    });

    const { result } = await splitIn(app, 'Théâtre/Hamlet.md');

    expect(result.moved).toEqual(['Personnages', 'Versions', 'Carnet']);
    expect(app.paths().filter(p => !p.endsWith('.md') || p.includes('/Personnages/') || p.includes('/Versions/'))).toEqual([
      'Théâtre/Hamlet/Carnet/Fiches personnages.base',
      'Théâtre/Hamlet/Personnages/HAMLET.md',
      'Théâtre/Hamlet/Versions/2026-01-01 10h00 - V1.md',
    ]);
    expect(app.vault.text('Théâtre/Hamlet/Carnet/Fiches personnages.base')).toContain('file.inFolder("Théâtre/Hamlet/Personnages")');
    expect(summary).toBe('Pièce découpée dans « Hamlet/ » (2 actes, 3 scènes) ; rangés dans la pièce : Personnages, Versions, Carnet.');
  });

  it('laisse en place un dossier annexe quand la pièce découpée en a déjà un', async () => {
    const app = FakeApp.with({
      'Théâtre/Hamlet.md': HAMLET,
      'Théâtre/Hamlet - Carnet/Lieux/Elseneur.md': '# Elseneur\n',
      'Théâtre/Hamlet/Carnet/Carnet.md': '# Carnet — Hamlet\n',
    });

    const { result } = await splitIn(app, 'Théâtre/Hamlet.md');

    expect(result).toMatchObject({ moved: [], kept: ['Carnet'] });
    expect(app.vault.text('Théâtre/Hamlet - Carnet/Lieux/Elseneur.md')).toBe('# Elseneur\n');
    expect(summary).toContain('« Hamlet - Carnet » laissé en place, « Hamlet/Carnet » existe déjà');
  });

  it('met les scènes d’une pièce sans actes à la racine du dossier, nommé d’après le titre', async () => {
    const app = await split({
      'Farce.md': '# La Farce\n\n### Scène 1 - Début\n\n**A :** a\n\n### Scène 2 - Fin\n\n**B :** b\n',
    }, 'Farce.md');

    expect(app.paths()).toEqual(['Farce.md', 'La Farce/Scène 1 - Début.md', 'La Farce/Scène 2 - Fin.md', 'La Farce/index.md']);
    expect(app.vault.text('La Farce/index.md')).toBe('# La Farce\n\n- [[Scène 1 - Début]]\n- [[Scène 2 - Fin]]\n');
    expect(app.vault.text('La Farce/Scène 2 - Fin.md')).toBe('**B :** b');
    expect(await assemblePlay(app as never, app.folder('La Farce') as never)).toBe(
      '# La Farce\n\n### Scène 1 - Début\n\n**A :** a\n\n### Scène 2 - Fin\n\n**B :** b',
    );
    expect(summary).toBe('Pièce découpée dans « La Farce/ » (0 acte, 2 scènes).');
  });

  it('prend le nom du fichier sans titre #, et nettoie un titre aux caractères interdits', async () => {
    const untitled = await split({ 'Pièces/Brouillon.md': '### Scène 1\n\n**A :** a' }, 'Pièces/Brouillon.md');
    const colon    = await split({ 'Roméo.md': '# Roméo : Juliette\n\n### Scène 1\n\n**R :** r' }, 'Roméo.md');

    expect(untitled.vault.text('Pièces/Brouillon/index.md')).toBe('# Brouillon\n\n- [[Scène 1]]\n');
    expect(colon.vault.text('Roméo - Juliette/index.md')).toBe('# Roméo : Juliette\n\n- [[Scène 1]]\n');
  });

  it('garde le texte d’un acte sans scènes dans le dossier de l’acte, et l’assemble à sa place', async () => {
    const app = await split({
      'P.md': '# P\n\n## Acte I\n\n### Scène 1\n\n**A :** a\n\n## Épilogue\n\n*Rideau.*\n',
    }, 'P.md');

    expect(app.paths()).toEqual(['P.md', 'P/Acte I/Scène 1.md', 'P/index.md', 'P/Épilogue/index.md']);
    expect(app.vault.text('P/Épilogue/index.md')).toBe('## Épilogue\n\n*Rideau.*');
    expect(app.vault.text('P/index.md')).toBe([
      '# P', '',
      '## Acte I', '', '- [[Scène 1]]', '',
      '## Épilogue', '', '*Rideau.*', '',
    ].join('\n'));
    expect(await assemblePlay(app as never, app.folder('P') as never))
      .toBe('# P\n\n## Acte I\n\n### Scène 1\n\n**A :** a\n\n## Épilogue\n\n*Rideau.*');
  });

  it('range à la racine les scènes qui précèdent le premier acte, et l’assemblage les remet en tête', async () => {
    const app = await split({
      'P.md': '# P\n\n### Prologue\n\n**A :** avant\n\n## Acte I\n\n### Scène 1\n\n**B :** pendant\n',
    }, 'P.md');

    expect(app.paths()).toEqual(['P.md', 'P/Acte I/Scène 1.md', 'P/Prologue.md', 'P/index.md']);
    expect(await assemblePlay(app as never, app.folder('P') as never)).toBe(
      '# P\n\n### Prologue\n\n**A :** avant\n\n## Acte I\n\n### Scène 1\n\n**B :** pendant',
    );
  });

  it('ne prévoit rien pour un document sans acte ni scène', async () => {
    const app = FakeApp.with({ 'Note.md': '# Note\n\n**A :** a' });

    expect(await planSplit(app as never, app.file('Note.md') as never)).toBeNull();
    expect(app.paths()).toEqual(['Note.md']);
  });

  it('échoue si un fichier porte déjà le nom du dossier de la pièce', async () => {
    const app = FakeApp.with({ 'P.md': '# P\n\n### Scène 1\n', 'P': 'fichier sans extension' });

    const plan = (await planSplit(app as never, app.file('P.md') as never))!;
    await expect(applySplit(app as never, plan)).rejects.toThrow('P existe déjà en tant que fichier.');
  });
});
