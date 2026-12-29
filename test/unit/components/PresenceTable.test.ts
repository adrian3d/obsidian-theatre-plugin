import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import PresenceTable from '../../../src/components/PresenceTable.vue';
import type { PresenceData } from '../../../src/presence-query';

const HAMLET: PresenceData = {
  title: 'Hamlet',
  scenes: [
    { short: '1', title: 'Acte I › Scène 1 - La terrasse', replies: 3 },
    { short: '2', title: 'Acte I › Scène 2 - La salle', replies: 1 },
    { short: '1', title: 'Acte II › Scène 1 - Le jardin', replies: 4 },
  ],
  acts: [{ title: 'Acte I', span: 2 }, { title: 'Acte II', span: 1 }],
  rows: [
    { name: 'HAMLET', hue: 210, group: null, replies: [2, 0, 4], words: [20, 0, 40], total: 6 },
    { name: 'OPHÉLIE', hue: null, group: null, replies: [1, 1, 0], words: [5, 10, 0], total: 2 },
  ],
  maxWords: 40,
};

async function mountTable(load: () => Promise<PresenceData>, onOpenScene = vi.fn()) {
  const wrapper = mount(PresenceTable, { props: { data: await load(), onOpenScene } });
  return { wrapper, onOpenScene };
}
const bodyRows = (w: VueWrapper) => w.findAll('table.theatre-presence-table tbody tr');
const cssVar = (el: Element, name: string) => (el as HTMLElement).style.getPropertyValue(name);

describe('PresenceTable', () => {
  it('n\'affiche ni titre de pièce ni tableau avant le chargement', () => {
    const wrapper = mount(PresenceTable, { props: { data: null } });

    expect(wrapper.find('.theatre-presence .theatre-toolbar-title').text()).toBe('');
    expect(wrapper.find('table').exists()).toBe(false);
  });

  it('affiche le titre de la pièce et le bouton « ↻ Actualiser »', async () => {
    const { wrapper } = await mountTable(async () => HAMLET);

    expect(wrapper.find('.theatre-toolbar-title').text()).toBe('Hamlet');
    expect(wrapper.find('button.theatre-toolbar-btn').text()).toBe('↻ Actualiser');
  });

  it('affiche le message à la place du tableau', async () => {
    const { wrapper } = await mountTable(async () => ({
      title: 'Hamlet', message: 'Aucune scène (###) dans cette pièce.', scenes: [], acts: [], rows: [], maxWords: 0,
    }));

    expect(wrapper.find('.theatre-no-data').text()).toBe('Aucune scène (###) dans cette pièce.');
    expect(wrapper.find('.theatre-presence-scroll').exists()).toBe(false);
    expect(wrapper.find('.theatre-toolbar-title').text()).toBe('Hamlet');
  });

  it('regroupe les scènes sous leurs actes dans une première ligne d\'en-tête', async () => {
    const { wrapper } = await mountTable(async () => HAMLET);

    const acts = wrapper.findAll('thead th.theatre-presence-act');
    expect(acts.map(a => [a.text(), a.attributes('colspan')])).toEqual([['Acte I', '2'], ['Acte II', '1']]);
    expect(wrapper.findAll('thead tr')).toHaveLength(2);
  });

  it('n\'a qu\'une ligne d\'en-tête pour une pièce sans actes', async () => {
    const { wrapper } = await mountTable(async () => ({ ...HAMLET, acts: [] }));

    expect(wrapper.findAll('thead tr')).toHaveLength(1);
    expect(wrapper.find('.theatre-presence-act').exists()).toBe(false);
  });

  it('numérote les colonnes de scène, avec le titre complet en infobulle, encadrées de « Personnage » et « Total »', async () => {
    const { wrapper } = await mountTable(async () => HAMLET);

    const header = wrapper.findAll('thead tr').at(-1)!;
    expect(header.find('th.theatre-presence-corner').text()).toBe('Personnage');
    const scenes = header.findAll('th.theatre-presence-scene');
    expect(scenes.map(s => s.text())).toEqual(['1', '2', '1']);
    expect(scenes.map(s => s.attributes('title'))).toEqual([
      'Acte I › Scène 1 - La terrasse',
      'Acte I › Scène 2 - La salle',
      'Acte II › Scène 1 - Le jardin',
    ]);
    expect(header.find('th.theatre-presence-total').text()).toBe('Total');
  });

  it('affiche une ligne par personnage : nom, répliques par scène (vide si absent) et total', async () => {
    const { wrapper } = await mountTable(async () => HAMLET);

    const rows = bodyRows(wrapper);
    expect(rows.map(r => r.find('th.theatre-presence-name').text())).toEqual(['HAMLET', 'OPHÉLIE']);
    expect(rows.map(r => r.findAll('td.theatre-presence-cell').map(c => c.text()))).toEqual([['2', '', '4'], ['1', '1', '']]);
    expect(rows.map(r => r.find('td.theatre-presence-total').text())).toEqual(['6', '2']);
  });

  it('marque les cases d\'absence par theatre-presence-empty', async () => {
    const { wrapper } = await mountTable(async () => HAMLET);

    const empty = bodyRows(wrapper).map(r => r.findAll('td.theatre-presence-cell').map(c => c.classes('theatre-presence-empty')));
    expect(empty).toEqual([[false, true, false], [false, false, true]]);
  });

  it('décrit chaque case en infobulle : répliques et mots, ou absence', async () => {
    const { wrapper } = await mountTable(async () => HAMLET);

    const titles = bodyRows(wrapper).map(r => r.findAll('td.theatre-presence-cell').map(c => c.attributes('title')));
    expect(titles).toEqual([
      [
        'HAMLET — Acte I › Scène 1 - La terrasse : 2 répliques, 20 mots',
        'HAMLET — Acte I › Scène 2 - La salle : absent',
        'HAMLET — Acte II › Scène 1 - Le jardin : 4 répliques, 40 mots',
      ],
      [
        'OPHÉLIE — Acte I › Scène 1 - La terrasse : 1 réplique, 5 mots',
        'OPHÉLIE — Acte I › Scène 2 - La salle : 1 réplique, 10 mots',
        'OPHÉLIE — Acte II › Scène 1 - Le jardin : absent',
      ],
    ]);
  });

  it('fonce chaque case selon les mots prononcés, rapportés au maximum de la pièce', async () => {
    const { wrapper } = await mountTable(async () => HAMLET);

    const shades = bodyRows(wrapper)[0].findAll('td.theatre-presence-cell').map(c => Number(cssVar(c.element, '--presence')));
    expect(shades[0]).toBeCloseTo(0.575);
    expect(shades[1]).toBe(0);
    expect(shades[2]).toBe(1);
  });

  it('laisse toutes les cases claires quand personne ne parle', async () => {
    const { wrapper } = await mountTable(async () => ({
      ...HAMLET, maxWords: 0, rows: [{ name: 'HAMLET', hue: null, group: null, replies: [0, 0, 0], words: [0, 0, 0], total: 0 }],
    }));

    expect(wrapper.findAll('td.theatre-presence-cell').map(c => cssVar(c.element, '--presence'))).toEqual(['0', '0', '0']);
  });

  it('colore le nom des personnages qui ont une teinte', async () => {
    const { wrapper } = await mountTable(async () => HAMLET);

    const [hamlet, ophelie] = bodyRows(wrapper).map(r => r.find('th.theatre-presence-name'));
    expect(hamlet.classes('theatre-colored')).toBe(true);
    expect(cssVar(hamlet.element, '--theatre-hue')).toBe('210');
    expect(ophelie.classes('theatre-colored')).toBe(false);
    expect(cssVar(ophelie.element, '--theatre-hue')).toBe('');
  });

  it('totalise les répliques par scène en pied de tableau', async () => {
    const { wrapper } = await mountTable(async () => HAMLET);

    const foot = wrapper.find('tfoot tr');
    expect(foot.find('th').text()).toBe('Répliques');
    expect(foot.findAll('td.theatre-presence-total').map(td => td.text())).toEqual(['3', '1', '4']);
  });

  it('ouvre la scène dont on clique l\'en-tête, par son rang', async () => {
    const { wrapper, onOpenScene } = await mountTable(async () => HAMLET);

    const headerButton = wrapper.findAll('th.theatre-presence-scene button')[2];
    expect(headerButton.element.tagName).toBe('BUTTON');
    expect(headerButton.attributes('type')).toBe('button');
    await headerButton.trigger('click');

    expect(onOpenScene).toHaveBeenCalledOnce();
    expect(onOpenScene).toHaveBeenCalledWith(2);
  });

  it('ouvre la scène dont on clique une case, présente ou non', async () => {
    const { wrapper, onOpenScene } = await mountTable(async () => HAMLET);

    const firstCellButton = bodyRows(wrapper)[0].findAll('td.theatre-presence-cell')[1].find('button');
    const secondCellButton = bodyRows(wrapper)[1].findAll('td.theatre-presence-cell')[0].find('button');
    expect(firstCellButton.attributes('aria-label')).toBe('HAMLET — Acte I › Scène 2 - La salle : absent');
    await firstCellButton.trigger('click');
    await secondCellButton.trigger('click');

    expect(onOpenScene.mock.calls).toEqual([[1], [0]]);
  });

  it('demande un rechargement par « ↻ Actualiser » et affiche les données reçues ensuite', async () => {
    const onRefresh = vi.fn();
    const wrapper = mount(PresenceTable, { props: { data: HAMLET, onRefresh } });

    await wrapper.find('button.theatre-toolbar-btn').trigger('click');
    await wrapper.setProps({ data: { ...HAMLET, title: 'Hamlet (révisé)' } });

    expect(onRefresh).toHaveBeenCalledOnce();
    expect(wrapper.find('.theatre-toolbar-title').text()).toBe('Hamlet (révisé)');
  });

});

describe('PresenceTable : groupes', () => {
  it('range les personnages par groupe, ceux sans groupe à la fin, sous un intertitre', async () => {
    const rows = [
      { name: 'HAMLET', hue: null, group: 'Le château', replies: [1, 0, 0], words: [1, 0, 0], total: 1 },
      { name: 'YORICK', hue: null, group: null, replies: [0, 0, 1], words: [0, 0, 1], total: 1 },
      { name: 'OPHÉLIE', hue: null, group: 'La maison Polonius', replies: [0, 1, 0], words: [0, 1, 0], total: 1 },
      { name: 'GERTRUDE', hue: null, group: 'le château', replies: [0, 1, 0], words: [0, 1, 0], total: 1 },
    ];
    const { wrapper } = await mountTable(async () => ({ ...HAMLET, rows }));

    expect(bodyRows(wrapper).map(r => r.find('th').text())).toEqual([
      'Le château', 'HAMLET', 'GERTRUDE', 'La maison Polonius', 'OPHÉLIE', 'Sans groupe', 'YORICK',
    ]);
    expect(wrapper.findAll('tr.theatre-group-row').map(r => r.findAll('td').map(td => td.text()))).toEqual([
      ['100%', '50%', '', '50%'],
      ['', '50%', '', '25%'],
      ['', '', '100%', '25%'],
    ]);
    expect(wrapper.find('tr.theatre-group-row td').attributes('title')).toBe('Le château — Acte I › Scène 1 - La terrasse : 1 mot sur 1 mot');
  });

  it('n’affiche qu’un groupe quand on le choisit, et revient à tous si ce groupe disparaît', async () => {
    const rows = [
      { name: 'HAMLET', hue: null, group: 'Le château', replies: [1, 0, 0], words: [1, 0, 0], total: 1 },
      { name: 'OPHÉLIE', hue: null, group: 'La maison Polonius', replies: [0, 1, 0], words: [0, 1, 0], total: 1 },
    ];
    const wrapper = mount(PresenceTable, { props: { data: { ...HAMLET, rows } } });

    await wrapper.find('select.theatre-group-shown').setValue('la maison polonius');
    expect(bodyRows(wrapper).map(r => r.find('th').text())).toEqual(['La maison Polonius', 'OPHÉLIE']);

    await wrapper.setProps({ data: { ...HAMLET, rows: rows.map(r => ({ ...r, group: 'Le château' })) } });
    expect(bodyRows(wrapper).map(r => r.find('th').text())).toEqual(['Le château', 'HAMLET', 'OPHÉLIE']);
  });

  it('sans aucun groupe, pas d’intertitre', async () => {
    const { wrapper } = await mountTable(async () => HAMLET);
    expect(wrapper.find('tr.theatre-group-row').exists()).toBe(false);
  });
});
