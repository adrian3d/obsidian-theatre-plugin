import { describe, expect, it, vi } from 'vitest';
import { mount, type DOMWrapper } from '@vue/test-utils';
import Shortcuts, { type ShortcutCommand } from '../../../src/components/Shortcuts.vue';
import { pluginCommands } from '../../../src/modals/shortcuts-modal';

const COMMANDS: ShortcutCommand[] = [
  { name: 'Nouvelle pièce…', keys: [] },
  { name: 'Insérer une réplique…', keys: [['Ctrl', 'Shift', 'R']] },
  { name: 'Raccourcis', keys: [['Ctrl', 'K'], ['F1']] },
];

function mountDialog(mod = 'Ctrl', commands = COMMANDS) {
  const onClose = vi.fn();
  const wrapper = mount(Shortcuts, { props: { mod, commands, onClose } });
  return { wrapper, onClose };
}

const keysOf = (row: DOMWrapper<Element>) => row.find('.theatre-shortcuts-keys').text().replace(/\s+/g, ' ').trim();
const tables = (w: ReturnType<typeof mountDialog>['wrapper']) => w.findAll('table.theatre-shortcuts-table');

describe('Shortcuts', () => {
  it('affiche la saisie des répliques puis les commandes du plugin, palette comprise', () => {
    const { wrapper } = mountDialog();

    expect(wrapper.find('h3').text()).toBe('Raccourcis');
    expect(wrapper.findAll('h4.theatre-shortcuts-section').map(h => h.text())).toEqual([
      'Saisie des répliques',
      'Commandes (palette : Ctrl+P)',
    ]);
    expect(tables(wrapper).map(t => t.findAll('tr').length)).toEqual([9, 3]);
  });

  it('nomme chaque commande comme la palette, avec ses raccourcis', () => {
    const { wrapper } = mountDialog();

    const rows = tables(wrapper)[1].findAll('tr');
    expect(rows.map(r => r.find('.theatre-shortcuts-label').text())).toEqual(['Nouvelle pièce…', 'Insérer une réplique…', 'Raccourcis']);
    expect(rows.map(keysOf)).toEqual(['', 'Ctrl+Shift+R', 'Ctrl+K ou F1']);
  });

  it('écrit « ⌘ » sur macOS, pour le clic sur un nom comme pour la palette', () => {
    const { wrapper } = mountDialog('⌘');

    expect(keysOf(tables(wrapper)[0].findAll('tr')[8])).toBe('⌘+clic');
    expect(wrapper.text()).toContain('Commandes (palette : ⌘+P)');
  });

  it('affiche chaque touche dans un kbd.theatre-kbd, séparée par « + »', () => {
    const { wrapper } = mountDialog();

    const shiftEnter = tables(wrapper)[0].findAll('tr')[3];
    expect(shiftEnter.findAll('kbd.theatre-kbd').map(k => k.text())).toEqual(['Shift', 'Entrée']);
    expect(shiftEnter.find('.theatre-shortcuts-label').text())
      .toBe('En fin de réplique → ligne suivante de la même réplique (vers)');
  });

  it('se ferme par le bouton « Fermer »', async () => {
    const { wrapper, onClose } = mountDialog();

    const button = wrapper.find('button.theatre-shortcuts-close');
    await button.trigger('click');

    expect(button.text()).toBe('Fermer');
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('pluginCommands', () => {
  const app = {
    commands: {
      listCommands: () => [
        { id: 'theatre-writer:insert-character-line', name: 'Théâtre Writer: Insérer une réplique…', hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'r' }] },
        { id: 'theatre-writer:new-carnet-sheet', name: 'Théâtre Writer: Nouvelle fiche : personnage, lieu, accessoire…' },
        { id: 'theatre-writer:show-shortcuts', name: 'Théâtre Writer: Raccourcis' },
        { id: 'editor:save-file', name: 'Enregistrer le fichier' },
      ],
    },
    hotkeyManager: {
      getHotkeys: (id: string) => (id === 'theatre-writer:show-shortcuts' ? [{ modifiers: ['Alt'], key: 'F1' }] : undefined),
      getDefaultHotkeys: () => undefined,
    },
  };

  it('reprend les commandes du plugin sans son préfixe, raccourcis de l’utilisateur compris', () => {
    expect(pluginCommands(app as never, { id: 'theatre-writer', name: 'Théâtre Writer' }, 'Ctrl')).toEqual([
      { name: 'Insérer une réplique…', keys: [['Ctrl', 'Shift', 'R']] },
      { name: 'Nouvelle fiche : personnage, lieu, accessoire…', keys: [] },
      { name: 'Raccourcis', keys: [['Alt', 'F1']] },
    ]);
  });
});
