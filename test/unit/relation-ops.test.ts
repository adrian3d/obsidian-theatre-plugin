import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { FakeEditor } from '../obsidian/fake-editor';
import { insertRelationMarker } from '../../src/editor-commands';
import { LINK_CHOICES, addFixedLink } from '../../src/relation-ops';

describe('insertRelationMarker', () => {
  const rapport = { from: 'HAMLET', to: 'OPHÉLIE', mutual: false, nature: 'rejet', note: 'Au couvent.' };

  it('sur une ligne vide, écrit le repère à sa place', () => {
    const editor = FakeEditor.at('**HAMLET :** Va.\n\n|');
    insertRelationMarker(editor as never, rapport);
    expect(editor.marked()).toBe('**HAMLET :** Va.\n\n> [!relation] HAMLET → OPHÉLIE : rejet\n> Au couvent.\n|');
  });

  it('au milieu d’un texte, l’ajoute après la ligne, séparé par une ligne vide', () => {
    const editor = FakeEditor.at('**HAMLET :** Va|.\n**OPHÉLIE :** Non.');
    insertRelationMarker(editor as never, { ...rapport, note: '' });
    expect(editor.getValue()).toBe('**HAMLET :** Va.\n\n> [!relation] HAMLET → OPHÉLIE : rejet\n\n**OPHÉLIE :** Non.');
  });
});

describe('addFixedLink', () => {
  const play = () => FakeApp.with({
    'H/index.md': '# H\n',
    'H/Scène 1.md': '**HAMLET :** a\n**GERTRUDE :** b',
    'H/Personnages/HAMLET.md': '---\npersonnage: HAMLET\nparents: []\n---\n# HAMLET\n',
  });
  const fm = (app: FakeApp, name: string) => app.metadataCache.getFileCache(app.file(`H/Personnages/${name}.md`) as never)?.frontmatter;

  it('propose les liens de A vers B et leur réciproque', () => {
    expect(LINK_CHOICES.map(c => [c.label, c.own, c.other])).toEqual([
      ['enfant de', 'parents', 'enfants'],
      ['parent de', 'enfants', 'parents'],
      ['conjoint de', 'conjoint', 'conjoint'],
      ['frère ou sœur de', 'fratrie', 'fratrie'],
      ['lié à', 'relations', 'relations'],
    ]);
  });

  it('« HAMLET enfant de GERTRUDE » écrit le lien dans les deux fiches, et crée celle qui manque', async () => {
    const app = play();

    await addFixedLink(app as never, app.file('H/Scène 1.md') as never, 'HAMLET', LINK_CHOICES[0], 'GERTRUDE');

    expect(fm(app, 'HAMLET')?.parents).toEqual(['[[GERTRUDE]]']);
    expect(fm(app, 'GERTRUDE')?.enfants).toEqual(['[[HAMLET]]']);
  });

  it('n’ajoute pas deux fois le même lien', async () => {
    const app = play();
    await addFixedLink(app as never, app.file('H/Scène 1.md') as never, 'HAMLET', LINK_CHOICES[0], 'GERTRUDE');
    await addFixedLink(app as never, app.file('H/Scène 1.md') as never, 'HAMLET', LINK_CHOICES[0], 'GERTRUDE');
    expect(fm(app, 'HAMLET')?.parents).toEqual(['[[GERTRUDE]]']);
  });

  it('garde une valeur seule existante et la complète en liste', async () => {
    const app = play();
    app.vault.put('H/Personnages/HAMLET.md', '---\nconjoint: "[[OPHÉLIE]]"\n---\n# HAMLET\n');
    await addFixedLink(app as never, app.file('H/Scène 1.md') as never, 'HAMLET', LINK_CHOICES[2], 'GERTRUDE');
    expect(fm(app, 'HAMLET')?.conjoint).toEqual(['[[OPHÉLIE]]', '[[GERTRUDE]]']);
  });
});
