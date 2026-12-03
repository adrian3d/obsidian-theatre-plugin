import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { playEntryFile } from '../../src/assembler';
import { loadCasting } from '../../src/casting-query';
import { prepareExport } from '../../src/export-context';
import { loadPlayNotes } from '../../src/notes-query';
import { loadPresence } from '../../src/presence-query';
import { currentPlayText } from '../../src/versions';
import { DEFAULT_SETTINGS } from '../../src/types';

/** Une fiche ou une page du carnet a son propre titre `#` : elle ne doit pas passer pour une pièce sans scène. */
const SINGLE = {
  'Le Phare.md': '---\npersonnages:\n  - MARTHE\n  - PAUL\n---\n# Le Phare\n\n### Scène 1\n\n**MARTHE :** Le vent.\n\n**PAUL :** Je monte. %% à revoir %%\n',
  'Le Phare - Personnages/MARTHE.md': '---\npersonnage: MARTHE\n---\n# MARTHE\n',
  'Le Phare - Carnet/Répartition des rôles.md': '---\nMARTHE: Léa\nPAUL: Léa\n---\n# Répartition des rôles\n',
};

const SPLIT = {
  'H/index.md': '---\npersonnages:\n  - HAMLET\n---\n# Hamlet\n',
  'H/Acte I/Scène 1.md': '### Scène 1\n\n**HAMLET :** Être.',
  'H/Carnet/Lieux/Elseneur.md': '---\ncarnet: lieu\n---\n# Elseneur\n',
};

const settings = { ...DEFAULT_SETTINGS, characterColors: false };

describe('vues et commandes lancées hors des scènes', () => {
  it('la répartition des rôles ouverte depuis sa page lit la pièce, pas la page', async () => {
    const app = FakeApp.with(SINGLE);
    const { data } = await loadCasting(app as never, app.file('Le Phare - Carnet/Répartition des rôles.md') as never, settings, null);

    expect(data.title).toBe('Le Phare');
    expect(data.message).toBeUndefined();
    expect(data.roles.map(r => [r.name, r.actor])).toEqual([['MARTHE', 'Léa'], ['PAUL', 'Léa']]);
    expect(data.issues.map(i => i.kind)).toEqual(['together']);
  });

  it('présence, export, version et notes depuis une fiche d’une pièce en un seul fichier', async () => {
    const app   = FakeApp.with(SINGLE);
    const sheet = app.file('Le Phare - Personnages/MARTHE.md') as never;

    expect(playEntryFile(app as never, sheet).path).toBe('Le Phare.md');
    const presence = await loadPresence(app as never, sheet, false);
    expect(presence.data.title).toBe('Le Phare');
    expect(presence.data.scenes.map(s => s.title)).toEqual(['Scène 1']);
    expect(presence.scenes[0].file.path).toBe('Le Phare.md');

    const exported = await prepareExport(app as never, sheet);
    expect([exported.title, exported.raw.includes('**PAUL :**')]).toEqual(['Le Phare', true]);
    expect(await currentPlayText(app as never, sheet)).toMatch(/^# Le Phare\n/);
    expect((await loadPlayNotes(app as never, sheet)).title).toBe('Le Phare');
  });

  it('pièce découpée : depuis une fiche du carnet rangée dans un sous-dossier', async () => {
    const app  = FakeApp.with(SPLIT);
    const lieu = app.file('H/Carnet/Lieux/Elseneur.md') as never;

    expect((await loadPresence(app as never, lieu, false)).data.rows.map(r => r.name)).toEqual(['HAMLET']);
    expect((await prepareExport(app as never, lieu)).title).toBe('Hamlet');
  });

  it('une scène ou un fichier hors de toute pièce reste lui-même', () => {
    const app = FakeApp.with({ ...SPLIT, 'Note.md': '# Note\n' });
    expect(playEntryFile(app as never, app.file('H/Acte I/Scène 1.md') as never).path).toBe('H/Acte I/Scène 1.md');
    expect(playEntryFile(app as never, app.file('Note.md') as never).path).toBe('Note.md');
  });
});
