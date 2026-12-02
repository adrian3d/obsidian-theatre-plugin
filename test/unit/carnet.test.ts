import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { CARNET_SHEETS, createCarnetSheet, openCarnet, sheetMarkdown } from '../../src/carnet';
import { assemblePlay, resolvePlayFrom } from '../../src/assembler';

const split = () => FakeApp.with({
  'Hamlet/index.md': '# Hamlet\n',
  'Hamlet/Acte I/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.',
  'Hamlet/Personnages/HAMLET.md': '# HAMLET\n',
});

describe('fiches du carnet', () => {
  it('propose six genres de fiches, chacun rangé dans son dossier', () => {
    expect(CARNET_SHEETS.map(s => [s.label, s.folder])).toEqual([
      ['Lieu', 'Lieux'],
      ['Accessoire', 'Accessoires'],
      ['Thème', 'Thèmes'],
      ['Contexte', 'Contexte'],
      ['Documentation', 'Documentation'],
      ['Mise en scène', 'Mise en scène'],
    ]);
  });

  it('écrit une fiche de lieu avec son genre en propriété, son titre et ses rubriques', () => {
    expect(sheetMarkdown(CARNET_SHEETS[0], 'Le quai')).toBe([
      '---', 'carnet: lieu', '---', '# Le quai', '',
      '## Description', '', '',
      '## Atmosphère', '', '',
      '## Scènes', '', '',
      '## Décor', '', '',
    ].join('\n'));
  });

  it('crée la fiche dans Carnet/Lieux de la pièce découpée, et la page du carnet qui la liste', async () => {
    const app = split();

    const file = await createCarnetSheet(app as never, app.file('Hamlet/Acte I/Scène 1.md') as never, CARNET_SHEETS[0], 'Le quai');

    expect(file.path).toBe('Hamlet/Carnet/Lieux/Le quai.md');
    expect(app.vault.text('Hamlet/Carnet/Carnet.md')).toBe([
      '# Carnet — Hamlet', '',
      'Fiches de travail de la pièce : rien de ce dossier n’est exporté. Voir aussi [[Relations]].', '',
      '## Personnages', '', '- [[HAMLET]]', '',
      '## Lieux', '', '- [[Le quai]]', '',
      '## Accessoires', '',
      '## Thèmes', '',
      '## Contexte', '',
      '## Documentation', '',
      '## Mise en scène', '',
    ].join('\n'));
  });

  it('range le carnet d’une pièce en un seul fichier à côté d’elle, dans « Pièce - Carnet »', async () => {
    const app = FakeApp.with({ 'Théâtre/Phèdre.md': '# Phèdre\n\n**PHÈDRE :** Je meurs.' });

    const file = await createCarnetSheet(app as never, app.file('Théâtre/Phèdre.md') as never, CARNET_SHEETS[1], 'Le glaive');

    expect(file.path).toBe('Théâtre/Phèdre - Carnet/Accessoires/Le glaive.md');
    expect(app.vault.text('Théâtre/Phèdre - Carnet/Carnet.md')).toContain('## Accessoires\n\n- [[Le glaive]]\n');
  });

  it('suffixe « (nouveau) » une fiche dont le nom existe déjà', async () => {
    const app = split();
    const scene = app.file('Hamlet/Acte I/Scène 1.md') as never;
    await createCarnetSheet(app as never, scene, CARNET_SHEETS[2], 'La folie');

    const again = await createCarnetSheet(app as never, scene, CARNET_SHEETS[2], 'La folie');

    expect(again.path).toBe('Hamlet/Carnet/Thèmes/La folie (nouveau).md');
  });

  it('la page du carnet garde ce que l’auteur y a écrit, et ses liens vers des fiches à créer, et met les listes à jour', async () => {
    const app = split();
    app.vault.put('Hamlet/Carnet/Carnet.md', '# Carnet — Hamlet\n\nMes idées en vrac.\n\n## Lieux\n\n- [[Ancien lieu]]\n\nÀ visiter.\n');
    app.vault.put('Hamlet/Carnet/Lieux/Elseneur.md', '# Elseneur');

    await openCarnet(app as never, app.file('Hamlet/index.md') as never);

    const home = app.vault.text('Hamlet/Carnet/Carnet.md');
    expect(home).toContain('Mes idées en vrac.');
    expect(home).toContain('- [[Elseneur]]');
    expect(home).toContain('- [[Ancien lieu]]');
    expect(home).toContain('À visiter.');
    expect(app.workspace.getActiveFile()?.path).toBe('Hamlet/Carnet/Carnet.md');
  });

  it('n’est jamais exporté : le carnet n’entre pas dans la pièce assemblée', async () => {
    const app = split();
    await createCarnetSheet(app as never, app.file('Hamlet/index.md') as never, CARNET_SHEETS[0], 'Le quai');

    expect(await assemblePlay(app as never, app.folder('Hamlet') as never)).toBe('# Hamlet\n\n## Acte I\n\n### Scène 1\n\n**HAMLET :** Être.');
  });
});

describe('resolvePlayFrom', () => {
  it('depuis une fiche du carnet ou des personnages, retrouve la pièce découpée', async () => {
    const app = split();
    await createCarnetSheet(app as never, app.file('Hamlet/index.md') as never, CARNET_SHEETS[0], 'Le quai');

    for (const path of ['Hamlet/Carnet/Lieux/Le quai.md', 'Hamlet/Carnet/Carnet.md', 'Hamlet/Personnages/HAMLET.md']) {
      expect(resolvePlayFrom(app as never, app.file(path) as never).root?.path).toBe('Hamlet');
    }
  });

  it('depuis le carnet d’une pièce en un seul fichier, retrouve ce fichier', async () => {
    const app = FakeApp.with({ 'Phèdre.md': '# Phèdre\n' });
    await createCarnetSheet(app as never, app.file('Phèdre.md') as never, CARNET_SHEETS[0], 'Trézène');

    expect(resolvePlayFrom(app as never, app.file('Phèdre - Carnet/Lieux/Trézène.md') as never).files.map(f => f.path)).toEqual(['Phèdre.md']);
  });
});

describe('page « Relations »', () => {
  it('« Ouvrir le carnet » écrit la page des relations, liée aux fiches et aux scènes', async () => {
    const app = FakeApp.with({
      'Hamlet/index.md': '# Hamlet\n',
      'Hamlet/Acte I/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.\n\n> [!rapport] HAMLET → OPHÉLIE : rejet',
      'Hamlet/Personnages/HAMLET.md': '---\nparents: "[[GERTRUDE]]"\n---\n# HAMLET\n',
    });

    await openCarnet(app as never, app.file('Hamlet/index.md') as never);

    const page = app.vault.text('Hamlet/Carnet/Relations.md');
    expect(page).toContain('- [[HAMLET]] — Parents : [[GERTRUDE]]');
    expect(page).toContain('### HAMLET et OPHÉLIE\n\n- [[Scène 1|Acte I › Scène 1]] : HAMLET → OPHÉLIE : rejet');
  });
});

describe('tableau des fiches dans Bases', () => {
  it('écrit Carnet/Fiches personnages.base : les fiches du dossier Personnages, en tableau groupé par groupe et en cartes', async () => {
    const { sheetsBase } = await import('../../src/carnet');
    expect(sheetsBase('Hamlet/Personnages')).toBe([
      'filters:',
      '  and:',
      '    - file.inFolder("Hamlet/Personnages")',
      'properties:',
      '  file.name:',
      '    displayName: Fiche',
      '  âge:',
      '    displayName: Âge',
      'views:',
      '  - type: table',
      '    name: Tableau',
      '    groupBy:',
      '      property: groupe',
      '      direction: ASC',
      '    order:',
      '      - file.name',
      '      - personnage',
      '      - âge',
      '      - emploi',
      '      - groupe',
      '      - parents',
      '      - enfants',
      '      - conjoint',
      '      - fratrie',
      '      - relations',
      '  - type: cards',
      '    name: Cartes',
      '    order:',
      '      - file.name',
      '      - emploi',
      '      - groupe',
      '',
    ].join('\n'));
  });

  it('la crée une fois, puis respecte les changements de l’auteur', async () => {
    const { openSheetsBase } = await import('../../src/carnet');
    const app = split();

    await openSheetsBase(app as never, app.file('Hamlet/Acte I/Scène 1.md') as never);
    app.vault.put('Hamlet/Carnet/Fiches personnages.base', 'views: []\n');
    await openSheetsBase(app as never, app.file('Hamlet/Acte I/Scène 1.md') as never);

    expect(app.vault.text('Hamlet/Carnet/Fiches personnages.base')).toBe('views: []\n');
    expect(app.workspace.getActiveFile()?.path).toBe('Hamlet/Carnet/Fiches personnages.base');
  });

  it('ouvre la base déjà créée sous son ancien nom, Distribution.base, sans en créer une autre', async () => {
    const { openSheetsBase } = await import('../../src/carnet');
    const app = split();
    app.vault.put('Hamlet/Carnet/Distribution.base', 'views: []\n');

    await openSheetsBase(app as never, app.file('Hamlet/Acte I/Scène 1.md') as never);

    expect(app.workspace.getActiveFile()?.path).toBe('Hamlet/Carnet/Distribution.base');
    expect(app.paths().filter(p => p.endsWith('.base'))).toEqual(['Hamlet/Carnet/Distribution.base']);
  });
});

describe('carte des relations', () => {
  it('écrit Carnet/Relations.canvas, garde les positions modifiées et ouvre la carte', async () => {
    const { writeRelationCanvas } = await import('../../src/relation-canvas-file');
    const app = FakeApp.with({
      'Hamlet/index.md': '# Hamlet\n',
      'Hamlet/Acte I/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.\n\n**OPHÉLIE :** Non.\n\n> [!rapport] HAMLET → OPHÉLIE : rejet',
      'Hamlet/Personnages/HAMLET.md': '# HAMLET\n',
    });

    await writeRelationCanvas(app as never, app.file('Hamlet/index.md') as never);
    const first = JSON.parse(app.vault.text('Hamlet/Carnet/Relations.canvas'));
    first.nodes[0].x = 1234;
    app.vault.put('Hamlet/Carnet/Relations.canvas', JSON.stringify(first));
    await writeRelationCanvas(app as never, app.file('Hamlet/index.md') as never);
    const second = JSON.parse(app.vault.text('Hamlet/Carnet/Relations.canvas'));

    expect(first.nodes.map((n: { file?: string; text?: string }) => n.file ?? n.text)).toEqual(['Hamlet/Personnages/HAMLET.md', 'OPHÉLIE']);
    expect(first.edges.map((e: { label: string }) => e.label)).toEqual(['rejet']);
    expect(second.nodes[0].x).toBe(1234);
    expect(app.workspace.getActiveFile()?.path).toBe('Hamlet/Carnet/Relations.canvas');
  });
});
