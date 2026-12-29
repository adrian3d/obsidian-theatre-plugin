import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import NotesPanel from '../../../src/components/NotesPanel.vue';
import type { NotesData } from '../../../src/notes-query';

const DATA: NotesData = {
  title: 'Hamlet',
  total: 3,
  groups: [
    { label: 'Acte I › Scène 1', file: 'H/Acte I/Scène 1.md', notes: [
      { line: 4, kind: 'comment', text: 'trop sec' },
      { line: 9, kind: 'todo', text: 'Écrire la fin' },
    ] },
    { label: 'Acte II › Scène 3', file: 'H/Acte II/Scène 3.md', notes: [{ line: 2, kind: 'question', text: 'Qui parle ?' }] },
  ],
};

describe('NotesPanel', () => {
  it('affiche le titre de la pièce et le nombre de notes', () => {
    const wrapper = mount(NotesPanel, { props: { data: DATA } });
    expect(wrapper.find('.theatre-toolbar-title').text()).toBe('Hamlet — 3 notes');
  });

  it('regroupe les notes sous leur scène, avec leur genre', () => {
    const wrapper = mount(NotesPanel, { props: { data: DATA } });

    expect(wrapper.findAll('.theatre-notes-group h4').map(h => h.text())).toEqual(['Acte I › Scène 1', 'Acte II › Scène 3']);
    expect(wrapper.findAll('.theatre-note').map(n => [n.attributes('data-kind'), n.find('.theatre-note-kind').text(), n.find('.theatre-note-text').text()]))
      .toEqual([['comment', 'Note', 'trop sec'], ['todo', 'À faire', 'Écrire la fin'], ['question', 'Question', 'Qui parle ?']]);
  });

  it('va à la note cliquée : fichier et ligne', async () => {
    const onOpenNote = vi.fn();
    const wrapper = mount(NotesPanel, { props: { data: DATA, onOpenNote } });

    const noteButton = wrapper.findAll('.theatre-note-button')[1];
    expect(noteButton.element.tagName).toBe('BUTTON');
    expect(noteButton.attributes('type')).toBe('button');
    await noteButton.trigger('click');

    expect(onOpenNote).toHaveBeenCalledWith('H/Acte I/Scène 1.md', 9);
  });

  it('affiche le message quand il n’y a pas de note, et demande un rechargement par « ↻ Actualiser »', async () => {
    const onRefresh = vi.fn();
    const wrapper = mount(NotesPanel, { props: { data: { title: 'P', total: 0, groups: [], message: 'Aucune note.' }, onRefresh } });

    await wrapper.find('button.theatre-toolbar-btn').trigger('click');

    expect(wrapper.find('.theatre-no-data').text()).toBe('Aucune note.');
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it('accorde « note » au singulier', () => {
    const wrapper = mount(NotesPanel, { props: { data: { ...DATA, total: 1 } } });
    expect(wrapper.find('.theatre-toolbar-title').text()).toBe('Hamlet — 1 note');
  });
});
