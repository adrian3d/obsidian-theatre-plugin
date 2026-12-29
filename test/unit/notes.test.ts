import { describe, expect, it } from 'vitest';
import { canSetLineNote, findNotes, lineNoteAt, setLineCalloutNote, setLineNote, stripNotes, stripNotesWithMap } from '../../src/notes';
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

  it('lit les encadrés et leurs continuations avec des fins CRLF', () => {
    expect(findNotes('A\r\n> [!note] n\r\n> suite\r\nB')).toEqual([
      { line: 1, kind: 'note', text: 'n suite' },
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

describe('notes de ligne', () => {
  it('conserve la correspondance des lignes après retrait des notes', () => {
    const result = stripNotesWithMap('### Scène 1\n%% idée %%\n**A :** Oui. %% à revoir %%\nSecond vers.');

    expect(result.text).toBe('### Scène 1\n**A :** Oui.\nSecond vers.');
    expect(result.lines).toEqual([
      { text: '### Scène 1', line: 0 },
      { text: '**A :** Oui.', line: 2 },
      { text: 'Second vers.', line: 3 },
    ]);
  });

  it('ajoute un commentaire sans toucher aux autres lignes', () => {
    expect(setLineNote('**A :** Oui.\n**B :** Non.', 0, 'à revoir'))
      .toBe('**A :** Oui. %% à revoir %%\n**B :** Non.');
  });

  it('remplace et retire le commentaire de la ligne', () => {
    const text = 'Avant %% ancien %% après\n**B :** Non.';
    expect(setLineNote(text, 0, 'nouveau')).toBe('Avant %% nouveau %% après\n**B :** Non.');
    expect(setLineNote(text, 0, '')).toBe('Avant après\n**B :** Non.');
    expect(lineNoteAt(text, 0)).toBe('ancien');
  });

  it('conserve les retours à la ligne Markdown lors de l’édition', () => {
    expect(setLineNote('Premier vers.  \nSecond vers.', 0, 'note'))
      .toBe('Premier vers. %% note %%  \nSecond vers.');
    expect(setLineNote('Avant %% note %%  \nAprès', 0, ''))
      .toBe('Avant   \nAprès');
    expect(setLineNote('Avant %% note %% \nAprès', 0, ''))
      .toBe('Avant  \nAprès');
  });

  it('ne change ni le texte inline ni les fins de ligne CRLF', () => {
    expect(setLineNote('foo%%ancien%%bar', 0, 'nouveau')).toBe('foo%%nouveau%%bar');
    expect(setLineNote('foo%%note%%bar', 0, '')).toBe('foobar');
    expect(setLineNote('A\r\nB\r\n', 1, 'note')).toBe('A\r\nB %% note %%\r\n');
    expect(stripNotesWithMap('A\r\n%% note %%\r\nB\r\n').text).toBe('A\r\nB\r\n');
  });

  it('interdit l’édition d’un commentaire multiple ou multiligne', () => {
    expect(canSetLineNote('Avant %% ouvert\nsuite', 0)).toBe(false);
    expect(canSetLineNote('Avant %% ouvert\nsuite', 1)).toBe(false);
    expect(canSetLineNote('%% un %% et %% deux %%', 0)).toBe(false);
    expect(canSetLineNote('Texte\n%% note %%', 1)).toBe(true);
  });

  it('refuse de corrompre un commentaire ouvert sur plusieurs lignes', () => {
    expect(() => setLineNote('Avant %% ouvert\nsuite', 0, 'nouveau')).toThrow(/plusieurs lignes/);
    expect(() => setLineNote('Avant %% ouvert\nsuite', 1, 'note')).toThrow(/plusieurs lignes/);
    expect(() => setLineNote('Texte', 4, 'note')).toThrow(/introuvable/);
  });

  it('ajoute un encadré > [!note] juste après la ligne source', () => {
    expect(setLineCalloutNote('**A :** Oui.\n**B :** Non.', 0, 'à revoir'))
      .toBe('**A :** Oui.\n> [!note] à revoir\n\n**B :** Non.');
  });

  it('remplace ou retire un encadré et ses lignes de continuation', () => {
    const text = '**A :** Oui.\n> [!note] ancien\n> suite\n**B :** Non.';
    expect(setLineCalloutNote(text, 0, 'nouveau'))
      .toBe('**A :** Oui.\n> [!note] nouveau\n\n**B :** Non.');
    expect(setLineCalloutNote(text, 0, ''))
      .toBe('**A :** Oui.\n**B :** Non.');
  });

  it('détache un encadré suivant lorsqu’on supprime la note de la ligne', () => {
    const text = 'A\n> [!note] première\n> [!todo] seconde\nB';
    expect(setLineCalloutNote(text, 0, ''))
      .toBe('A\n\n> [!todo] seconde\nB');
  });

  it('conserve les fins de ligne CRLF et l’absence de retour final', () => {
    expect(setLineCalloutNote('A\r\nB\r\n', 0, 'note'))
      .toBe('A\r\n> [!note] note\r\n\r\nB\r\n');
    expect(setLineCalloutNote('A', 0, 'note')).toBe('A\n> [!note] note');
  });

  it('convertit une ancienne note de commentaire lors de la validation', () => {
    expect(setLineCalloutNote('Avant %% ancien %% après', 0, 'nouveau'))
      .toBe('Avant après\n> [!note] nouveau');
  });

  it('écrit et change le type d’encadré choisi', () => {
    expect(setLineCalloutNote('A\nB', 0, 'à faire', 'todo'))
      .toBe('A\n> [!todo] à faire\n\nB');
    expect(setLineCalloutNote('A\n> [!note] ancien\n\nB', 0, 'nouveau', 'question'))
      .toBe('A\n> [!question] nouveau\n\nB');
    expect(() => setLineCalloutNote('A', 0, 'note', 'rapport')).toThrow(/forme/);
  });

  it('refuse une ligne portant à la fois un commentaire et un encadré', () => {
    expect(canSetLineNote('Avant %% ancien %%\n> [!note] suite', 0)).toBe(false);
  });
});
