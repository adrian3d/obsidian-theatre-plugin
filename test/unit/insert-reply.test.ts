import { describe, expect, it } from 'vitest';
import { FakeEditor } from '../obsidian/fake-editor';
import { insertReplyLabel } from '../../src/editor-commands';

describe('insertReplyLabel', () => {
  it('sur une ligne vide : y écrit « **HAMLET :** » et place le curseur après', () => {
    const editor = FakeEditor.at('Texte\n|');
    insertReplyLabel(editor as never, 'HAMLET');
    expect(editor.marked()).toBe('Texte\n**HAMLET :** |');
  });

  it('sur un « ** » commencé : le remplace', () => {
    const editor = FakeEditor.at('**|');
    insertReplyLabel(editor as never, 'HAMLET');
    expect(editor.marked()).toBe('**HAMLET :** |');
  });

  it('sur une ligne écrite : ajoute la réplique deux lignes plus bas', () => {
    const editor = FakeEditor.at('**OPHÉLIE :** Mon seigneur.|');
    insertReplyLabel(editor as never, 'HAMLET');
    expect(editor.marked()).toBe('**OPHÉLIE :** Mon seigneur.\n\n**HAMLET :** |');
  });
});
