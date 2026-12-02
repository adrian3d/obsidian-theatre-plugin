import { describe, expect, it } from 'vitest';
import { relationsPage } from '../../src/relations-page';
import type { RelationsData } from '../../src/relations-query';

const DATA: RelationsData = {
  title: 'Hamlet',
  characters: ['HAMLET', 'OPHÉLIE', 'GERTRUDE', 'HORATIO'],
  groups: [null, null, null, null],
  scenes: [{ title: 'Acte I › Scène 1', file: 'H/Acte I/Scène 1.md', line: null }, { title: 'Acte I › Scène 2', file: 'H/Acte I/Scène 2.md', line: null }],
  links: [{ from: 'HAMLET', to: 'GERTRUDE', kind: 'parents' }, { from: 'HAMLET', to: 'HORATIO', kind: 'relations' }],
  steps: [
    { scene: -1, sceneTitle: 'Au lever du rideau', from: 'HAMLET', to: 'OPHÉLIE', mutual: false, nature: 'amour', note: '', file: 'H/Personnages/HAMLET.md', line: null, absent: [] },
    { scene: 0, sceneTitle: 'Acte I › Scène 1', from: 'HAMLET', to: 'HORATIO', mutual: true, nature: 'amitié', note: '', file: 'H/Acte I/Scène 1.md', line: 4, absent: [] },
    { scene: 1, sceneTitle: 'Acte I › Scène 2', from: 'OPHÉLIE', to: 'HAMLET', mutual: false, nature: 'désarroi', note: 'Il la repousse.', file: 'H/Acte I/Scène 2.md', line: 6, absent: ['HAMLET'] },
  ],
};

const link = (path: string, label: string) => `[[${path.replace(/\.md$/, '').split('/').pop()}|${label}]]`;

describe('relationsPage', () => {
  it('écrit les liens de chaque personnage, puis la chronologie de chaque paire', () => {
    expect(relationsPage(DATA, link, name => `[[${name}]]`)).toBe([
      '# Relations — Hamlet', '',
      '> [!info] Page tenue à jour par Théâtre Writer',
      '> Elle est réécrite à chaque mise à jour : écrivez dans les fiches (liens, rubrique « Rapports ») et dans les scènes (repères `[!rapport]`).',
      '',
      '## Liens', '',
      '- [[HAMLET]] — Parents : [[GERTRUDE]] · Autres liens : [[HORATIO]]',
      '- [[GERTRUDE]] — Enfants : [[HAMLET]]',
      '- [[HORATIO]] — Autres liens : [[HAMLET]]',
      '',
      '## Au fil de la pièce', '',
      '### HAMLET et OPHÉLIE', '',
      '- Au lever du rideau : HAMLET → OPHÉLIE : amour',
      '- [[Scène 2|Acte I › Scène 2]] : OPHÉLIE → HAMLET : désarroi — Il la repousse. ⚠ HAMLET ne parle pas dans cette scène',
      '',
      '### HAMLET et HORATIO', '',
      '- [[Scène 1|Acte I › Scène 1]] : HAMLET ↔ HORATIO : amitié',
      '',
    ].join('\n'));
  });

  it('sans relation : le dit', () => {
    expect(relationsPage({ ...DATA, links: [], steps: [] }, link, n => n)).toContain('Aucune relation pour l’instant.');
  });
});
