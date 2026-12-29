import { describe, expect, it } from 'vitest';
import { findNotes, stripNotes } from '../../src/notes';
import { buildScript } from '../../src/script';
import { characterStats } from '../../src/stats';
import { buildPresence } from '../../src/presence';

describe('stripNotes', () => {
  it('retire un commentaire sur sa ligne, et la ligne avec', () => {
    expect(stripNotes('### Scène 1\n%% idée : couper ? %%\n**A :** Oui.')).toBe('### Scène 1\n**A :** Oui.');
  });

  it('retire un commentaire dans une réplique et garde la réplique', () => {
    expect(stripNotes('**A :** Oui. %% à revoir %%')).toBe('**A :** Oui.');
    expect(stripNotes('**A :** Oui %% vraiment ? %% et non.')).toBe('**A :** Oui  et non.');
  });

  it('retire un commentaire sur plusieurs lignes', () => {
    expect(stripNotes('**A :** Oui.\n\n%%\nnote\nsur deux lignes\n%%\n\n**B :** Non.')).toBe('**A :** Oui.\n\n\n**B :** Non.');
    expect(stripNotes('Avant %% début\nsuite %% après')).toBe('Avant\n après');
  });

  it('ne coupe pas une réplique en vers : la ligne de note disparaît, le vers suivant reste dans la réplique', () => {
    expect(stripNotes('**A :** Premier vers,\n%% rime faible %%\nSecond vers.')).toBe('**A :** Premier vers,\nSecond vers.');
  });

  it('un commentaire jamais refermé court jusqu’à la fin, comme dans Obsidian', () => {
    expect(stripNotes('**A :** Oui.\n%% brouillon\n**B :** Non.')).toBe('**A :** Oui.');
  });

  it('retire un encadré « > [!note] » et ses lignes, mais garde une citation ordinaire', () => {
    expect(stripNotes('**A :** Oui.\n> [!todo] Reprendre\n> la fin\n**B :** Non.\n> Une citation.'))
      .toBe('**A :** Oui.\n**B :** Non.\n> Une citation.');
  });

  it('retire aussi les repères de rapport et leur commentaire dans le mode preview', () => {
    expect(stripNotes('**A :** Oui.\n> [!rapport] A → B : amour\n> Il hésite.\n**B :** Non.'))
      .toBe('**A :** Oui.\n**B :** Non.');
  });

  it('laisse intact un texte sans note', () => {
    const text = '# P\n\n### Scène 1\n\n**A :** 100 % sûr.\n\n*Il sort.*';
    expect(stripNotes(text)).toBe(text);
  });
});

describe('findNotes', () => {
  it('trouve commentaires et encadrés, avec leur ligne, leur genre et leur texte', () => {
    const text = [
      '### Scène 1',
      '%% idée : couper ? %%',
      '**A :** Oui. %% à revoir %%',
      '%%',
      'note',
      'sur deux lignes',
      '%%',
      '> [!todo] Reprendre',
      '> la fin',
      '> [!question]- Pourquoi ?',
    ].join('\n');

    expect(findNotes(text)).toEqual([
      { line: 1, kind: 'comment', text: 'idée : couper ?' },
      { line: 2, kind: 'comment', text: 'à revoir' },
      { line: 3, kind: 'comment', text: 'note sur deux lignes' },
      { line: 7, kind: 'todo', text: 'Reprendre la fin' },
      { line: 9, kind: 'question', text: 'Pourquoi ?' },
    ]);
  });

  it('reconnaît l’encadré de note proposé par la complétion', () => {
    expect(findNotes('> [!note] Idée : couper la scène')).toEqual([
      { line: 0, kind: 'note', text: 'Idée : couper la scène' },
    ]);
  });

  it('ne trouve rien dans un texte sans note', () => {
    expect(findNotes('**A :** 100 % sûr.')).toEqual([]);
  });
});


describe('notes hors de la pièce', () => {
  const PLAY = [
    '# P', '', '### Scène 1', '',
    '%% couper la suite ? %%',
    '**A :** Oui. %% trop sec %%',
    '> [!todo] Écrire la réponse de B',
    '> **B :** ébauche',
    '**B :** Non.',
  ].join('\n');

  it('l’export ne contient aucune note', () => {
    const items = buildScript(PLAY, [], { includeCharacterList: false, characterListOrder: 'appearance', includeSceneCast: false, frenchTypography: false });
    expect(JSON.stringify(items)).not.toMatch(/%%|trop sec|todo|ébauche/);
    expect(items.filter(i => i.kind === 'character').map(i => 'text' in i && i.text)).toEqual(['A', 'B']);
  });

  it('les statistiques ne comptent ni les répliques ni les mots des notes', () => {
    expect([...characterStats(PLAY)].map(([name, s]) => [name, s.replies, s.words])).toEqual([['A', 1, 1], ['B', 1, 1]]);
  });

  it('le tableau de présence non plus', () => {
    const presence = buildPresence([{ act: null, title: 'Scène 1', content: PLAY }], []);
    expect(presence.rows.map(r => [r.name, r.replies[0]])).toEqual([['A', 1], ['B', 1]]);
  });
});
