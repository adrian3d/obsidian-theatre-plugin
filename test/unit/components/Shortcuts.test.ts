import { describe, expect, it, vi } from 'vitest';
import { mount, type DOMWrapper } from '@vue/test-utils';
import Shortcuts from '../../../src/components/Shortcuts.vue';

function mountDialog(mod = 'Ctrl') {
  const onClose = vi.fn();
  const wrapper = mount(Shortcuts, { props: { mod, onClose } });
  return { wrapper, onClose };
}

const keysOf = (row: DOMWrapper<Element>) => row.find('.theatre-shortcuts-keys').text().replace(/\s+/g, '');

describe('Shortcuts', () => {
  it('affiche le titre et trois sections', () => {
    const { wrapper } = mountDialog();

    expect(wrapper.find('h3').text()).toBe('🎭 Raccourcis Théâtre Writer');
    expect(wrapper.findAll('h4.theatre-shortcuts-section').map(h => h.text())).toEqual([
      'Raccourcis clavier',
      'Saisie des répliques',
      'Palette de commandes (Ctrl+P)',
    ]);
  });

  it('liste 3 raccourcis clavier, 8 aides de saisie et 31 commandes', () => {
    const { wrapper } = mountDialog();

    expect(wrapper.findAll('table.theatre-shortcuts-table').map(t => t.findAll('tr').length)).toEqual([3, 8, 31]);
  });

  it('écrit les raccourcis avec la touche de modification reçue : « Ctrl+Shift+R »', () => {
    const { wrapper } = mountDialog('Ctrl');

    const rows = wrapper.findAll('table.theatre-shortcuts-table')[0].findAll('tr');
    expect(rows.map(keysOf)).toEqual(['Ctrl+Shift+R', 'Ctrl+Shift+D', 'Ctrl+clic']);
    expect(rows.map(r => r.find('.theatre-shortcuts-label').text())).toEqual([
      'Insérer une réplique (palette de personnages)',
      'Insérer / encadrer une didascalie',
      'Sur un nom de personnage → sa fiche (édition et lecture)',
    ]);
  });

  it('écrit « ⌘ » sur macOS, dans les raccourcis comme dans le titre de la palette', () => {
    const { wrapper } = mountDialog('⌘');

    const first = wrapper.findAll('table.theatre-shortcuts-table')[0].find('tr');
    expect(keysOf(first)).toBe('⌘+Shift+R');
    expect(wrapper.text()).toContain('Palette de commandes (⌘+P)');
  });

  it('affiche chaque touche dans un kbd.theatre-kbd, séparée par « + »', () => {
    const { wrapper } = mountDialog();

    const shiftEnter = wrapper.findAll('table.theatre-shortcuts-table')[1].findAll('tr')[3];
    expect(shiftEnter.findAll('kbd.theatre-kbd').map(k => k.text())).toEqual(['Shift', 'Entrée']);
    expect(keysOf(shiftEnter)).toBe('Shift+Entrée');
    expect(shiftEnter.find('.theatre-shortcuts-label').text())
      .toBe('En fin de réplique → ligne suivante de la même réplique (vers)');
  });

  it('nomme les commandes de la palette par le mot à taper', () => {
    const { wrapper } = mountDialog();

    const rows = wrapper.findAll('table.theatre-shortcuts-table')[2].findAll('tr');
    expect(rows.map(r => r.find('kbd').text())).toEqual([
      'nouvelle pièce', 'nouvelle scène', 'insérer une scène', 'renuméroter', 'scène suivante',
      'aller à la scène', 'relire', 'renommer', 'fiche', 'compléter', 'panneau', 'évolution', 'lien', 'matrice', 'carte', 'relations',
      'distribution', 'arbre', 'cohérence', 'présence', 'version', 'note', 'notes de la pièce',
      'nouvelle fiche', 'carnet', 'mettre à jour', 'statistiques', 'découper', 'exporter', 'rôle', 'raccourcis',
    ]);
    expect(rows[30].find('.theatre-shortcuts-label').text()).toBe('Afficher cette fenêtre');
  });

  it('se ferme par le bouton « Fermer »', async () => {
    const { wrapper, onClose } = mountDialog();

    const button = wrapper.find('button.theatre-confirm-btn');
    await button.trigger('click');

    expect(button.text()).toBe('Fermer');
    expect(onClose).toHaveBeenCalledOnce();
  });
});
