import { describe, expect, it } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { FakeApp } from '../obsidian/fake-app';
import { loadCoherence, newKinshipErrors } from '../../src/coherence-query';
import { loadCharacterPresence } from '../../src/character-presence';
import { writeLink } from '../../src/relation-ops';
import { CoherenceView } from '../../src/coherence-view';

const play = () => FakeApp.with({
  'D/index.md': '---\npersonnages:\n  - MARTHE\n  - PAUL\n  - LE MARIN\n---\n# La danse\n',
  'D/Scène 1.md': '### Scène 1\n\n**MARTHE :** Viens.\n\n**PAUL :** Oui.',
  'D/Personnages/MARTHE.md': '---\npersonnage: MARTHE\nâge: 30\nenfants:\n  - "[[PAUL]]"\n---\n# MARTHE\n',
  'D/Personnages/PAUL.md': '---\npersonnage: PAUL\nâge: 32\n---\n# PAUL\n',
});

describe('loadCoherence', () => {
  it('lit la distribution, les âges, les liens et les didascalies de la pièce', async () => {
    const app = play();
    const data = await loadCoherence(app as never, app.file('D/Scène 1.md') as never);

    expect(data.title).toBe('La danse');
    expect(data.issues.map(i => [i.code, i.message])).toEqual([
      ['kin-age', 'MARTHE (30 ans) n’est pas plus âgé que son enfant PAUL (32 ans).'],
      ['one-way', 'La fiche de MARTHE le dit (enfants : PAUL), celle de PAUL ne le dit pas.'],
      ['silent-role', 'LE MARIN, de la distribution, ne parle jamais et aucune didascalie ne le nomme.'],
    ]);
  });

  it('la correction proposée écrit le lien dans l’autre fiche', async () => {
    const app = play();
    const scene = app.file('D/Scène 1.md');
    const issue = (await loadCoherence(app as never, scene as never)).issues.find(i => i.fix)!;

    await writeLink(app as never, scene as never, issue.fix!);

    expect(app.vault.text('D/Personnages/PAUL.md')).toContain('parents:\n  - "[[MARTHE]]"');
    expect((await loadCoherence(app as never, scene as never)).issues.map(i => i.code)).not.toContain('one-way');
  });

  it('dans la fiche : seuls les signalements qui concernent le personnage', async () => {
    const app = play();
    const presence = await loadCharacterPresence(app as never, app.file('D/Personnages/PAUL.md') as never, '', 130);
    expect(presence.issues.map(i => i.code)).toEqual(['kin-age', 'one-way']);
  });
});

describe('newKinshipErrors', () => {
  it('annonce l’incohérence qu’ajouterait un lien, avant de l’écrire', async () => {
    const app = play();
    const errors = await newKinshipErrors(app as never, app.file('D/Scène 1.md') as never, [
      { from: 'PAUL', kind: 'fratrie', to: 'MARTHE' }, { from: 'MARTHE', kind: 'fratrie', to: 'PAUL' },
    ]);
    expect(errors.map(e => e.message)).toEqual(['PAUL est à la fois enfant et frère ou sœur de MARTHE.']);
    expect(await newKinshipErrors(app as never, app.file('D/Scène 1.md') as never, [])).toEqual([]);
  });
});

describe('CoherenceView', () => {
  it('affiche les signalements par domaine, et complète une fiche d’un clic', async () => {
    const app = play();
    const view = new CoherenceView({ app } as never);
    await view.onOpen();
    await view.setState({ file: 'D/Scène 1.md' }, {} as never);
    await flushPromises();
    const el = view.contentEl;

    expect([...el.querySelectorAll('.theatre-coherence-section h4')].map(h => h.textContent)).toEqual(['Parenté', 'Liens et rapports', 'Présence en scène']);
    expect(el.querySelector('.theatre-coherence-count')?.textContent).toBe('1 incohérence · 2 points à vérifier');

    (el.querySelector('.theatre-issue-fix') as HTMLButtonElement).click();
    await flushPromises();
    expect(app.vault.text('D/Personnages/PAUL.md')).toContain('[[MARTHE]]');
    expect(el.querySelector('.theatre-issue-fix')).toBeNull();
  });
});
