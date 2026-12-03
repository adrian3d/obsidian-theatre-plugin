import { describe, expect, it } from 'vitest';
import { FakeApp } from '../obsidian/fake-app';
import { addToCast, speakersOutsideCast } from '../../src/cast-file';
import { loadCasting } from '../../src/casting-query';
import { assignRole, syncCastingPages } from '../../src/casting-ops';
import { characterCard } from '../../src/character-card';
import { loadPanelContext } from '../../src/character-panel-query';
import { openCharacterSheet } from '../../src/character-sheets';
import { loadCoherence } from '../../src/coherence-query';
import { prepareExport } from '../../src/export-context';
import { loadPresence } from '../../src/presence-query';
import { loadRelations } from '../../src/relations-query';
import { loadStats } from '../../src/stats-query';
import { DEFAULT_SETTINGS } from '../../src/types';

/** Un petit rôle (LE GARDE) dans la distribution, sans fiche : il entre une fois pour annoncer le roi. */
const PLAY = {
  'R/index.md': '---\npersonnages:\n  - LE ROI\n  - LA REINE\n  - LE GARDE, soldat du palais\n---\n# Le Roi\n',
  'R/Acte I/Scène 1.md': '### Scène 1\n\n**LA REINE :** Il tarde.\n\n**LE GARDE :** Le roi arrive !\n\n*LE GARDE sort.*',
  'R/Acte I/Scène 2.md': '### Scène 2\n\n**LE ROI :** Me voici.\n\n**LA REINE :** Enfin.',
  'R/Personnages/LE ROI.md': '---\npersonnage: LE ROI\n---\n# LE ROI\n',
  'R/Personnages/LA REINE.md': '---\npersonnage: LA REINE\n---\n# LA REINE\n',
};

const settings = { ...DEFAULT_SETTINGS, characterColors: false, wordsPerMinute: 130, dailyWordGoal: 0, writingLog: {} };

describe('un petit rôle dans la distribution, sans fiche', () => {
  it('compte dans la présence, les relations, la répartition des rôles et les statistiques par comédien', async () => {
    const app  = FakeApp.with({ ...PLAY, 'R/Carnet/Répartition des rôles.md': '---\nLE ROI: Marc\nLA REINE: Léa\nLE GARDE: Marc\n---\n' });
    const from = app.file('R/Acte I/Scène 1.md') as never;

    expect((await loadPresence(app as never, from, false)).data.rows.map(r => [r.name, r.total])).toEqual([['LE ROI', 1], ['LA REINE', 2], ['LE GARDE', 1]]);
    expect((await loadRelations(app as never, from)).characters).toContain('LE GARDE');

    const casting = (await loadCasting(app as never, from, settings, null)).data;
    expect(casting.roles.map(r => [r.name, r.actor])).toEqual([['LE ROI', 'Marc'], ['LA REINE', 'Léa'], ['LE GARDE', 'Marc']]);
    expect(casting.actors.find(a => a.name === 'Marc')?.roles).toEqual(['LE ROI', 'LE GARDE']);
    expect(casting.issues).toEqual([]);

    const stats = await loadStats(app as never, from, settings, 0);
    expect(stats.casting?.actors.map(a => [a.actor, a.roles])).toEqual([['Marc', ['LE GARDE', 'LE ROI']], ['Léa', ['LA REINE']]]);
  });

  it('ne fait l’objet d’aucun signalement de cohérence', async () => {
    const app = FakeApp.with(PLAY);
    const { issues } = await loadCoherence(app as never, app.file('R/index.md') as never);
    expect(issues.filter(i => i.characters.includes('LE GARDE'))).toEqual([]);
  });

  it('figure dans la distribution exportée, et le panneau du personnage le présente sans fiche', async () => {
    const app = FakeApp.with(PLAY);
    expect((await prepareExport(app as never, app.file('R/index.md') as never)).cast.map(m => m.name)).toContain('LE GARDE');

    const context = await loadPanelContext(app as never, app.file('R/Acte I/Scène 1.md') as never, false);
    const card = characterCard(context, 'LE GARDE', { order: 0, line: 4 });
    expect(card.sheet).toBeNull();
    expect(card.description).toBe('soldat du palais');
  });

  it('entre dans la distribution sans fiche ; la page de répartition reçoit sa ligne', async () => {
    const app = FakeApp.with({
      ...PLAY,
      'R/index.md': '---\npersonnages:\n  - LE ROI\n  - LA REINE\n---\n# Le Roi\n',
      'R/Carnet/Répartition des rôles.md': '---\nLE ROI: Marc\nLA REINE: Léa\n---\n',
    });
    const scene = app.file('R/Acte I/Scène 1.md') as never;

    const found = await speakersOutsideCast(app as never, scene);
    expect(found?.names).toEqual(['LE GARDE']);
    expect(await addToCast(app as never, found!.play, 'LE GARDE')).toBe(true);
    expect(await addToCast(app as never, found!.play, 'le garde')).toBe(false);
    await syncCastingPages(app as never, scene);

    expect(app.vault.text('R/index.md')).toBe('---\npersonnages:\n  - LE ROI\n  - LA REINE\n  - LE GARDE\n---\n# Le Roi\n');
    expect(app.vault.text('R/Carnet/Répartition des rôles.md')).toBe('---\nLE ROI: Marc\nLA REINE: Léa\nLE GARDE: \n---\n');
    expect(app.vault.getAbstractFileByPath('R/Personnages/LE GARDE.md')).toBeNull();
    expect(await speakersOutsideCast(app as never, scene)).toBeNull();

    await assignRole(app as never, scene, 'R/Carnet/Répartition des rôles.md', 'LE GARDE', 'Marc');
    expect(app.vault.text('R/Carnet/Répartition des rôles.md')).toBe('---\nLE ROI: Marc\nLA REINE: Léa\nLE GARDE: Marc\n---\n');
  });

  it('une fiche créée pour un personnage absent de la distribution l’y fait entrer', async () => {
    const app = FakeApp.with(PLAY);
    await openCharacterSheet(app as never, app.file('R/index.md') as never, 'LE BOUFFON');
    expect(app.vault.text('R/index.md')).toContain('  - LE BOUFFON\n');
  });
});
