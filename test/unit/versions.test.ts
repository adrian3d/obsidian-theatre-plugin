import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { openMarkdownView } from '../obsidian/fake-editor';
import {
  VersionPickerModal, currentPlayText, formatVersionDate, listVersions, saveVersion, versionText,
} from '../../src/versions';

const NOW = new Date(2026, 2, 5, 9, 7);

const splitPlay = () => FakeApp.with({
  'Hamlet/index.md': '---\npersonnages:\n  - HAMLET\n---\n# Hamlet\n',
  'Hamlet/Acte I/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.',
});

describe('saveVersion', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => { vi.useRealTimers(); });

  it('enregistre la pièce assemblée dans Versions/, datée à la minute, avec le libellé en frontmatter', async () => {
    const app = splitPlay();

    const version = await saveVersion(app as never, app.file('Hamlet/Acte I/Scène 1.md') as never, 'Avant relecture');

    expect(version.path).toBe('Hamlet/Versions/2026-03-05 09h07 - Avant relecture.md');
    expect(app.vault.text(version.path)).toBe(
      `---\nversion: "Avant relecture"\ndate: ${NOW.toISOString()}\n---\n\n# Hamlet\n\n## Acte I\n\n### Scène 1\n\n**HAMLET :** Être.\n`,
    );
  });

  it('nettoie le nom de fichier mais garde le libellé exact, et numérote un doublon', async () => {
    const app = splitPlay();
    const file = app.file('Hamlet/index.md');

    const first  = await saveVersion(app as never, file as never, 'Avant / après ?');
    const second = await saveVersion(app as never, file as never, 'Avant / après ?');

    expect(first.path).toBe('Hamlet/Versions/2026-03-05 09h07 - Avant - après -.md');
    expect(second.path).toBe('Hamlet/Versions/2026-03-05 09h07 - Avant - après - (2).md');
    expect(app.vault.text(second.path)).toMatch(/^---\nversion: "Avant \/ après \?"\n/);
  });

  it('range les versions d’un fichier unique à côté de lui, avec le texte de l’éditeur ouvert et sans frontmatter', async () => {
    const app = FakeApp.with({ 'Théâtre/Hamlet.md': '---\npersonnages:\n  - HAMLET\n---\n# Hamlet\n\nsur le disque\n' });
    openMarkdownView(app, app.file('Théâtre/Hamlet.md'), '---\npersonnages:\n  - HAMLET\n---\n# Hamlet\n\nen cours de frappe\n');

    const version = await saveVersion(app as never, app.file('Théâtre/Hamlet.md') as never, 'V1');

    expect(version.path).toBe('Théâtre/Hamlet - Versions/2026-03-05 09h07 - V1.md');
    expect(app.vault.text(version.path)).toBe(`---\nversion: "V1"\ndate: ${NOW.toISOString()}\n---\n\n# Hamlet\n\nen cours de frappe\n`);
  });
});

describe('currentPlayText', () => {
  it('donne le titre de l’index et la pièce assemblée, après avoir enregistré les éditeurs des scènes', async () => {
    const app = splitPlay();
    const view = openMarkdownView(app, app.file('Hamlet/Acte I/Scène 1.md'), '');

    expect(await currentPlayText(app as never, app.file('Hamlet/index.md') as never)).toEqual({
      title: 'Hamlet',
      text: '# Hamlet\n\n## Acte I\n\n### Scène 1\n\n**HAMLET :** Être.',
    });
    expect(view.saves).toBe(1);
  });

  it('donne pour un fichier unique son nom de fichier, et non son titre #, et le texte du disque', async () => {
    const app = FakeApp.with({ 'Hamlet (brouillon).md': '# Hamlet\n\n**HAMLET :** Être.\n' });

    expect(await currentPlayText(app as never, app.file('Hamlet (brouillon).md') as never)).toEqual({
      title: 'Hamlet (brouillon)',
      text: '# Hamlet\n\n**HAMLET :** Être.',
    });
  });
});

describe('listVersions', () => {
  it('liste les versions .md de la plus récente à la plus ancienne, libellé et date tirés du frontmatter', () => {
    const app = splitPlay();
    app.vault.put('Hamlet/Versions/2026-01-02 10h00 - B.md', '---\nversion: "Première"\ndate: 2026-01-02T10:00:00.000Z\n---\n\ntexte');
    app.vault.put('Hamlet/Versions/2026-03-05 09h07 - A.md', '---\nversion: "Seconde"\n---\n\ntexte');
    app.vault.put('Hamlet/Versions/2026-03-05 09h07 - A (2).md', 'sans frontmatter');
    app.vault.put('Hamlet/Versions/notes.txt', '');

    const versions = listVersions(app as never, app.file('Hamlet/Acte I/Scène 1.md') as never);

    expect(versions.map(v => [v.file.path, v.label, v.date])).toEqual([
      ['Hamlet/Versions/2026-03-05 09h07 - A (2).md', '2026-03-05 09h07 - A (2)', ''],
      ['Hamlet/Versions/2026-03-05 09h07 - A.md', 'Seconde', ''],
      ['Hamlet/Versions/2026-01-02 10h00 - B.md', 'Première', '2026-01-02T10:00:00.000Z'],
    ]);
  });

  it('renvoie une liste vide sans dossier de versions', () => {
    const app = splitPlay();

    expect(listVersions(app as never, app.file('Hamlet/index.md') as never)).toEqual([]);
  });
});

describe('affichage des versions', () => {
  it('lit le texte d’une version sans son frontmatter', async () => {
    const app = FakeApp.with({ 'v.md': '---\nversion: "V1"\n---\n\n# Hamlet\n\n' });

    expect(await versionText(app as never, app.file('v.md') as never)).toBe('# Hamlet');
  });

  it('formate une date ISO en français, et rend une chaîne vide pour une date illisible', () => {
    expect(formatVersionDate(NOW.toISOString())).toBe('5 mars 2026 à 09:07');
    expect(formatVersionDate('')).toBe('');
    expect(formatVersionDate('pas une date')).toBe('');
  });

  it('affiche dans le sélecteur le libellé suivi de la date quand elle existe', () => {
    const app = FakeApp.with({ 'v.md': '' });
    const file = app.file('v.md');
    const chosen: string[] = [];
    const modal = new VersionPickerModal(app as never, [], v => chosen.push(v.label));

    expect(modal.getItemText({ file: file as never, label: 'V1', date: NOW.toISOString() })).toBe('V1 — 5 mars 2026 à 09:07');
    expect(modal.getItemText({ file: file as never, label: 'V2', date: '' })).toBe('V2');
    modal.onChooseItem({ file: file as never, label: 'V3', date: '' });
    expect(chosen).toEqual(['V3']);
  });
});
