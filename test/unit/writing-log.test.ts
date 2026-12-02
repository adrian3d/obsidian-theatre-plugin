import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WritingTracker, countAllWords, dayKey, lastDays, pruneLog } from '../../src/writing-log';

describe('countAllWords', () => {
  it('compte titres, répliques et didascalies, sans le frontmatter ni le balisage', () => {
    const content = [
      '---',
      'personnages:',
      '  - HAMLET, prince de Danemark',
      '---',
      '# Hamlet',
      '## Acte I',
      '**HAMLET :** Être ou ne pas être.',
      '*Il sort.*',
      '> [[Scène 1]] ==surligné== `code`',
      '---',
    ].join('\n');

    expect(countAllWords(content)).toBe(15);
  });

  it.each([
    ['', 0],
    ['aujourd\'hui c’est-à-dire', 2],
    ['mot_composé', 2],
    ['1789 ~~barré~~ | cellule |', 3],
  ])('compte « %s » pour %i mots', (content, n) => {
    expect(countAllWords(content)).toBe(n);
  });
});

describe('dayKey', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('formate une date locale en AAAA-MM-JJ', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(dayKey(new Date(2026, 11, 31))).toBe('2026-12-31');
  });

  it('prend la date du jour par défaut', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 2, 10, 0));

    expect(dayKey()).toBe('2026-12-02');
  });
});

describe('lastDays', () => {
  it('renvoie les n derniers jours jusqu’à aujourd’hui, avec jour de semaine et mots', () => {
    const log = { '2026-11-30': 120, '2026-12-02': -15, '2026-11-01': 999 };

    expect(lastDays(log, 3, new Date(2026, 11, 2, 18, 30))).toEqual([
      { day: '2026-11-30', label: 'lun.', words: 120 },
      { day: '2026-12-01', label: 'mar.', words: 0 },
      { day: '2026-12-02', label: 'mer.', words: -15 },
    ]);
  });

  it('franchit un changement d’année', () => {
    expect(lastDays({}, 2, new Date(2027, 0, 1)).map(d => d.day)).toEqual(['2026-12-31', '2027-01-01']);
  });

  it('renvoie une liste vide pour zéro jour', () => {
    expect(lastDays({ '2026-12-02': 5 }, 0, new Date(2026, 11, 2))).toEqual([]);
  });

  describe('avec la date du jour par défaut', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 11, 2, 9, 0));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('se termine aujourd’hui', () => {
      expect(lastDays({ '2026-12-02': 7 }, 1)).toEqual([{ day: '2026-12-02', label: 'mer.', words: 7 }]);
    });
  });
});

describe('pruneLog', () => {
  it('garde les 400 derniers jours et retire les plus anciens', () => {
    const log = { '2025-10-27': 1, '2025-10-28': 2, '2026-12-02': 3, '2024-01-01': 4 };

    expect(pruneLog(log, new Date(2026, 11, 2))).toEqual({ '2025-10-28': 2, '2026-12-02': 3 });
  });

  it('ne modifie pas le journal reçu', () => {
    const log = { '2020-01-01': 1 };

    pruneLog(log, new Date(2026, 11, 2));

    expect(log).toEqual({ '2020-01-01': 1 });
  });
});

describe('WritingTracker', () => {
  const setup = () => {
    const log: Record<string, number> = {};
    const changed = vi.fn();
    return { log, changed, tracker: new WritingTracker(() => log, changed) };
  };
  const noon = new Date(2026, 11, 2, 12, 0);

  it('prend la première lecture d’un fichier comme point de départ sans rien compter', () => {
    const { log, changed, tracker } = setup();

    tracker.observe('Pièce.md', 'Un deux trois', noon);

    expect(log).toEqual({});
    expect(changed).not.toHaveBeenCalled();
  });

  it('compte en net les mots ajoutés puis supprimés dans la journée', () => {
    const { log, changed, tracker } = setup();

    tracker.observe('Pièce.md', 'Un deux', noon);
    tracker.observe('Pièce.md', 'Un deux trois quatre cinq', noon);
    tracker.observe('Pièce.md', 'Un deux trois quatre', noon);

    expect(log).toEqual({ '2026-12-02': 2 });
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('ne signale rien quand le nombre de mots ne change pas', () => {
    const { log, changed, tracker } = setup();

    tracker.observe('Pièce.md', 'Un deux', noon);
    tracker.observe('Pièce.md', 'Trois quatre', noon);

    expect(log).toEqual({});
    expect(changed).not.toHaveBeenCalled();
  });

  it('suit chaque fichier séparément', () => {
    const { log, tracker } = setup();

    tracker.observe('a.md', 'Un', noon);
    tracker.observe('b.md', 'Un deux trois', noon);
    tracker.observe('a.md', 'Un deux', noon);

    expect(log).toEqual({ '2026-12-02': 1 });
  });

  it('range les mots au jour de l’observation et lit le total du jour', () => {
    const { log, tracker } = setup();

    tracker.observe('a.md', 'Un', new Date(2026, 11, 1, 23, 0));
    tracker.observe('a.md', 'Un deux', new Date(2026, 11, 1, 23, 30));
    tracker.observe('a.md', 'Un deux trois quatre', new Date(2026, 11, 2, 0, 30));

    expect(log).toEqual({ '2026-12-01': 1, '2026-12-02': 2 });
    expect(tracker.today(new Date(2026, 11, 2, 8, 0))).toBe(2);
    expect(tracker.today(new Date(2026, 11, 3))).toBe(0);
  });

  it('ajoute au journal existant', () => {
    const log: Record<string, number> = { '2026-12-02': 10 };
    const tracker = new WritingTracker(() => log, () => {});

    tracker.observe('a.md', 'Un', noon);
    tracker.observe('a.md', 'Un deux trois', noon);

    expect(log).toEqual({ '2026-12-02': 12 });
  });

  describe('avec l’horloge du système', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(noon);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('date les observations et lit le total d’aujourd’hui par défaut', () => {
      const { log, tracker } = setup();

      tracker.observe('a.md', 'Un');
      tracker.observe('a.md', 'Un deux trois');

      expect(log).toEqual({ '2026-12-02': 2 });
      expect(tracker.today()).toBe(2);
    });
  });
});
