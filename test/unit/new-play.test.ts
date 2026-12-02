import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { createPlay, playMarkdown, type NewPlaySpec } from '../../src/new-play';

const spec = (over: Partial<NewPlaySpec> = {}): NewPlaySpec => ({
  title: 'Les silences', author: '', cast: [], acts: 1, scenes: 1, ...over,
});

describe('playMarkdown', () => {
  it('écrit l’auteur et la distribution en capitales dans les propriétés, le titre et un acte d’une scène', () => {
    const md = playMarkdown(spec({ author: 'Ana', cast: ['alice, sa sœur', 'Bob'] }));

    expect(md).toBe([
      '---', 'auteur: Ana', 'personnages:', '  - ALICE, sa sœur', '  - BOB', '---', '',
      '# Les silences', '', '---', '',
      '## Acte I', '',
      '### Scène 1', '', '*[Didascalie d’ouverture]*', '', '**ALICE :** ', '', '',
    ].join('\n'));
  });

  it('sans distribution ni auteur : pas de frontmatter, personnage générique', () => {
    expect(playMarkdown(spec())).toBe([
      '# Les silences', '', '---', '',
      '## Acte I', '', '### Scène 1', '', '*[Didascalie d’ouverture]*', '', '**PERSONNAGE :** ', '', '',
    ].join('\n'));
  });

  it('0 acte et 2 scènes : scènes à la racine avec une didascalie d’ouverture', () => {
    expect(playMarkdown(spec({ acts: 0, scenes: 2, cast: ['ZOÉ'] }))).toBe([
      '---', 'personnages:', '  - ZOÉ', '---', '',
      '# Les silences', '', '---', '',
      '### Scène 1', '', '*[Didascalie d’ouverture]*', '', '**ZOÉ :** ', '',
      '### Scène 2', '', '*[Didascalie d’ouverture]*', '', '**ZOÉ :** ', '', '',
    ].join('\n'));
  });

  it('garde l’auteur sans distribution', () => {
    expect(playMarkdown(spec({ author: ' Camille Arnaud ' }))).toMatch(/^---\nauteur: Camille Arnaud\n---\n\n# Les silences\n/);
  });

  it('2 actes numérotés en chiffres romains', () => {
    const md = playMarkdown(spec({ acts: 2 }));
    expect(md).toContain('## Acte I\n');
    expect(md).toContain('## Acte II\n');
  });

  it('met entre guillemets une description que YAML lirait autrement : « LE ROI: vieux »', () => {
    expect(playMarkdown(spec({ cast: ['le roi, a: b'] }))).toContain('  - "LE ROI, a: b"\n');
  });
});

describe('createPlay', () => {
  it('crée « Les silences.md » dans le dossier demandé', async () => {
    const app = FakeApp.with({ 'Pièces/note.md': '' });

    const file = await createPlay(app as never, 'Pièces', spec());

    expect(file.path).toBe('Pièces/Les silences.md');
    expect(app.vault.text('Pièces/Les silences.md')).toBe(playMarkdown(spec()));
  });

  it('à la racine, et suffixe « (nouveau) » si le fichier existe déjà', async () => {
    const app = FakeApp.with({ 'Les silences.md': 'ancien' });

    const file = await createPlay(app as never, '', spec());

    expect(file.path).toBe('Les silences (nouveau).md');
    expect(app.vault.text('Les silences.md')).toBe('ancien');
  });

  it('retire du nom de fichier les caractères interdits : « Qui ? Moi/Toi »', async () => {
    const app = FakeApp.with({});
    const file = await createPlay(app as never, '', spec({ title: 'Qui ? Moi/Toi' }));
    expect(file.path).not.toMatch(/[?/]/);
  });
});
