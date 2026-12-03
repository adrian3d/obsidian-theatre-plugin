import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import StatsPanel from '../../../src/components/StatsPanel.vue';
import type { StatsData, WritingData } from '../../../src/stats';

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
const fr = (n: number) => n.toLocaleString('fr-FR');

const HAMLET_STATS: StatsData = {
  sourceLabel: 'Hamlet',
  rows: [
    { name: 'HAMLET', count: 30, pct: 60, width: 100, words: 1234, duration: '9 min' },
    { name: 'OPHÉLIE', count: 20, pct: 40, width: 67, words: 400, duration: '3 min' },
  ],
  replies: 50,
  words: 1634,
  duration: '12 min',
};

const WEEK: WritingData = {
  today: 250,
  goal: 500,
  days: [
    { day: '2026-11-30', label: 'L', words: 600, height: 100 },
    { day: '2026-12-01', label: 'M', words: 120, height: 20 },
    { day: '2026-12-02', label: 'M', words: 250, height: 42 },
  ],
};

async function mountPanel(load: () => Promise<StatsData>) {
  return mount(StatsPanel, { props: { data: await load() } });
}

describe('StatsPanel', () => {
  it('affiche seulement le titre tant que les statistiques ne sont pas chargées', () => {
    const wrapper = mount(StatsPanel, { props: { data: null } });

    expect(wrapper.find('h4').text()).toBe('Répliques par personnage');
    expect(wrapper.find('table').exists()).toBe(false);
    expect(wrapper.find('.theatre-no-data').exists()).toBe(false);
  });

  it('titre la barre du nom de la pièce et garde « Actualiser » quand un message remplace le tableau', async () => {
    const wrapper = await mountPanel(async () => ({
      rows: [], replies: 0, words: 0, duration: '',
      sourceLabel: 'Hamlet',
      message: 'Aucune réplique trouvée. Utilisez **NOM :** pour marquer les répliques.',
    }));

    expect(wrapper.find('.theatre-toolbar-title').text()).toBe('Hamlet');
    expect(wrapper.find('.theatre-no-data').text()).toBe('Aucune réplique trouvée. Utilisez **NOM :** pour marquer les répliques.');
    expect(wrapper.find('table').exists()).toBe(false);
    expect(wrapper.find('.theatre-toolbar-btn').exists()).toBe(true);
  });

  it('titre la barre « Statistiques » sans pièce', async () => {
    const wrapper = await mountPanel(async () => ({ rows: [], replies: 0, words: 0, duration: '', message: 'Ouvrez un fichier de pièce.' }));

    expect(wrapper.find('.theatre-toolbar-title').text()).toBe('Statistiques');
    expect(wrapper.find('.theatre-no-data').text()).toBe('Ouvrez un fichier de pièce.');
  });

  it('temps de parole par comédien : ses rôles sous son nom, sans comédien à la fin, menu des hypothèses', async () => {
    const casting: StatsData['casting'] = {
      pages:  [{ path: 'C/Répartition des rôles.md', name: 'Répartition des rôles' }, { path: 'C/Répartition des rôles 2.md', name: 'Répartition des rôles 2' }],
      page:   'C/Répartition des rôles.md',
      actors: [
        { actor: 'Marc', roles: ['HAMLET', 'LE SPECTRE'], replies: 31, words: 1300, pct: 80, width: 100, duration: '10 min' },
        { actor: null, roles: ['OPHÉLIE'], replies: 20, words: 334, pct: 20, width: 26, duration: '3 min' },
      ],
    };
    const wrapper = mount(StatsPanel, { props: { data: { ...HAMLET_STATS, casting } } });

    const rows = wrapper.findAll('.theatre-stats-actors tr');
    expect(rows.map(r => squash(r.find('.theatre-stat-name').text()))).toEqual(['Marc HAMLET, LE SPECTRE', 'Sans comédien OPHÉLIE']);
    expect(rows.map(r => r.find('.theatre-stat-pct').text())).toEqual(['80%', '20%']);
    expect(rows[1].find('.theatre-stat-name').classes()).toContain('theatre-stat-loose');
    expect(rows[0].attributes('title')).toBe(`HAMLET, LE SPECTRE · ${fr(1300)} mots · ≈ 10 min`);

    await wrapper.find('.theatre-stats-casting-page').setValue('C/Répartition des rôles 2.md');
    expect(wrapper.emitted('selectCasting')).toEqual([['C/Répartition des rôles 2.md']]);

    const single = mount(StatsPanel, { props: { data: { ...HAMLET_STATS, casting: { ...casting, pages: casting.pages.slice(0, 1) } } } });
    expect(single.find('.theatre-stats-casting-page').exists()).toBe(false);
    expect(mount(StatsPanel, { props: { data: HAMLET_STATS } }).find('.theatre-stats-actors').exists()).toBe(false);
  });

  it('affiche une ligne par personnage : nom, répliques, pourcentage et barre', async () => {
    const wrapper = await mountPanel(async () => HAMLET_STATS);

    expect(wrapper.findAll('thead th').map(th => th.text())).toEqual(['Personnage', '#', '%', '']);
    const rows = wrapper.findAll('table.theatre-stats-table tbody tr');
    expect(rows.map(r => r.findAll('td').slice(0, 3).map(td => td.text()))).toEqual([
      ['HAMLET', '30', '60%'],
      ['OPHÉLIE', '20', '40%'],
    ]);
    expect(rows[0].find('.theatre-stat-name').text()).toBe('HAMLET');
    expect(rows.map(r => (r.find('.theatre-bar-bg .theatre-bar-fill').element as HTMLElement).style.width)).toEqual(['100%', '67%']);
  });

  it('donne en infobulle de chaque ligne les mots, en français, et la durée', async () => {
    const wrapper = await mountPanel(async () => HAMLET_STATS);

    const titles = wrapper.findAll('tbody tr').map(r => squash(r.attributes('title') ?? ''));
    expect(titles).toEqual([squash(`${fr(1234)} mots · ≈ 9 min`), '400 mots · ≈ 3 min']);
  });

  it('affiche le total des répliques, des mots et la durée', async () => {
    const wrapper = await mountPanel(async () => HAMLET_STATS);

    expect(squash(wrapper.find('.theatre-total').text())).toBe(squash(`Total : 50 répliques · ${fr(1634)} mots · ≈ 12 min`));
  });

  it('accorde « réplique » au singulier pour une seule réplique', async () => {
    const wrapper = await mountPanel(async () => ({
      rows: [{ name: 'HAMLET', count: 1, pct: 100, width: 100, words: 5, duration: '< 1 min' }],
      replies: 1, words: 5, duration: '< 1 min',
    }));

    expect(squash(wrapper.find('.theatre-total').text())).toBe('Total : 1 réplique · 5 mots · ≈ < 1 min');
  });

  it('demande un rechargement par « ↻ Actualiser »', async () => {
    const onRefresh = vi.fn();
    const wrapper = mount(StatsPanel, { props: { data: HAMLET_STATS, onRefresh } });

    await wrapper.find('button.theatre-toolbar-btn').trigger('click');

    expect(wrapper.find('button.theatre-toolbar-btn').text()).toBe('↻ Actualiser');
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it('affiche les nouvelles données reçues de la coquille', async () => {
    const wrapper = mount(StatsPanel, { props: { data: HAMLET_STATS } });

    await wrapper.setProps({ data: { ...HAMLET_STATS, sourceLabel: 'Phèdre', rows: [HAMLET_STATS.rows[1]] } });

    expect(wrapper.find('.theatre-toolbar-title').text()).toBe('Phèdre');
    expect(wrapper.findAll('tbody tr').map(r => r.find('.theatre-stat-name').text())).toEqual(['OPHÉLIE']);
  });

  describe('écriture', () => {
    it('n\'apparaît pas sans données d\'écriture', async () => {
      const wrapper = await mountPanel(async () => HAMLET_STATS);

      expect(wrapper.text()).not.toContain('Écriture');
      expect(wrapper.find('.theatre-week').exists()).toBe(false);
    });

    it('affiche les mots du jour sur l\'objectif et la barre de progression', async () => {
      const wrapper = await mountPanel(async () => ({ ...HAMLET_STATS, writing: WEEK }));

      expect(wrapper.find('h4.theatre-writing-title').text()).toBe('Écriture');
      const today = wrapper.findAll('.theatre-total')[1];
      expect(squash(today.text())).toBe('Aujourd’hui : 250 mots sur 500');
      expect((wrapper.find('.theatre-goal-bar .theatre-bar-fill').element as HTMLElement).style.width).toBe('50%');
    });

    it('coche l\'objectif atteint et plafonne la barre à 100 %', async () => {
      const wrapper = await mountPanel(async () => ({ ...HAMLET_STATS, writing: { ...WEEK, today: 1200 } }));

      expect(squash(wrapper.findAll('.theatre-total')[1].text())).toBe(squash(`Aujourd’hui : ${fr(1200)} mots sur 500 ✓`));
      expect((wrapper.find('.theatre-goal-bar .theatre-bar-fill').element as HTMLElement).style.width).toBe('100%');
    });

    it('sans objectif, n\'affiche que les mots du jour, sans barre ni jour atteint', async () => {
      const wrapper = await mountPanel(async () => ({ ...HAMLET_STATS, writing: { ...WEEK, goal: 0 } }));

      expect(squash(wrapper.findAll('.theatre-total')[1].text())).toBe('Aujourd’hui : 250 mots');
      expect(wrapper.find('.theatre-goal-bar').exists()).toBe(false);
      expect(wrapper.findAll('.theatre-week-reached')).toHaveLength(0);
    });

    it('dessine la semaine : un jour par colonne, hauteur, infobulle et jours où l\'objectif est atteint', async () => {
      const wrapper = await mountPanel(async () => ({ ...HAMLET_STATS, writing: WEEK }));

      const days = wrapper.findAll('.theatre-week .theatre-week-day');
      expect(days.map(d => d.find('span').text())).toEqual(['L', 'M', 'M']);
      expect(days.map(d => d.attributes('title'))).toEqual(['2026-11-30 : 600 mots', '2026-12-01 : 120 mots', '2026-12-02 : 250 mots']);
      expect(days.map(d => (d.find('.theatre-week-track .theatre-week-bar').element as HTMLElement).style.height)).toEqual(['100%', '20%', '42%']);
      expect(days.map(d => d.find('.theatre-week-bar').classes('theatre-week-reached'))).toEqual([true, false, false]);
    });

    it('reste affichée même quand un message remplace le tableau', async () => {
      const wrapper = await mountPanel(async () => ({
        rows: [], replies: 0, words: 0, duration: '', message: 'Ouvrez un fichier de pièce.', writing: WEEK,
      }));

      expect(wrapper.find('.theatre-no-data').exists()).toBe(true);
      expect(wrapper.find('h4.theatre-writing-title').exists()).toBe(true);
      expect(wrapper.findAll('.theatre-week-day')).toHaveLength(3);
    });
  });
});
