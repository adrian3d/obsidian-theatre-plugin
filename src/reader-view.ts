import { Component, MarkdownRenderer, TFile } from 'obsidian';
import { shallowRef } from 'vue';
import { playEntryFile, playScope, playTitle, sceneBlockWithMap, resolvePlayFrom } from './assembler';
import { canSetLineNotes, findNotes, isLineNoteKind, setLineCalloutNote, stripNotesWithMap } from './notes';
import { decorateReaderLines, sourceLineContexts, type ReaderLine } from './reader-lines';
import { PlayFileView } from './ui/play-file-view';
import PlayReader from './components/PlayReader.vue';
import { openAt } from './ui/open-at';
import { notifyFailure } from './ui/notify';
import { saveOpenViews } from './play-ops';
import { createPlaySnapshot } from './play-snapshot';

export const READER_VIEW_TYPE = 'theatre-reader-view';

export class PlayReaderView extends PlayFileView {
  private title        = '';
  private revision     = shallowRef(0);
  private withoutNotes = shallowRef(false);
  private rendered: Component | null = null;

  getViewType()    { return READER_VIEW_TYPE; }
  getDisplayText() { return this.title ? `Relecture — ${this.title}` : 'Relecture'; }
  getIcon()        { return 'book-open'; }

  protected async openPlay(): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(this.filePath);
    if (!(file instanceof TFile)) return;

    const play = resolvePlayFrom(this.app, file);
    this.title = play.root ? await playTitle(this.app, play.root) : playEntryFile(this.app, file).basename;
    this.playScope = playScope(play);
    this.show(PlayReader, () => ({
      title:    this.title,
      revision: this.revision.value,
      withoutNotes: this.withoutNotes.value,
      onTogglePreview: () => { this.withoutNotes.value = !this.withoutNotes.value; },
      render:   (el: HTMLElement) => this.renderPlay(el),
    }));
  }

  protected async playChanged(): Promise<void> {
    this.revision.value++;
  }

  private async renderPlay(el: HTMLElement): Promise<void> {
    const focusLine = el.dataset.noteFocusLine;
    const focusFile = el.dataset.noteFocusFile ?? '';
    delete el.dataset.noteFocusLine;
    delete el.dataset.noteFocusFile;
    const file = this.app.vault.getAbstractFileByPath(this.filePath);
    el.empty();
    if (!(file instanceof TFile)) {
      el.createEl('p', { cls: 'theatre-no-data', text: 'Fichier introuvable.' });
      return;
    }

    this.rendered?.unload();
    const component = this.rendered = this.addChild(new Component());
    const play = resolvePlayFrom(this.app, file);
    const snapshot = await createPlaySnapshot(this.app, play);
    let currentAct: string | null = null;
    const contents = new Map<string, string>();

    for (const scene of play.files) {
      const act = play.root && scene.parent && scene.parent !== play.root ? scene.parent.name : null;
      if (act && act !== currentAct) el.createEl('h2', { cls: 'theatre-reader-act', text: act });
      currentAct = act;

      const box  = el.createDiv({ cls: 'theatre-reader-scene' });
      box.setAttr('data-scene-path', scene.path);
      const edit = box.createEl('button', { cls: 'theatre-reader-edit', text: 'Modifier' });
      edit.setAttr('aria-label', scene.path);
      edit.addEventListener('click', () => void openAt(this.app, scene));
      const content  = snapshot.read(scene);
      contents.set(scene.path, content);
      const block    = await sceneBlockWithMap(this.app, scene, content);
      const source   = block.markdown;
      const stripped = stripNotesWithMap(source);
      const markdown = this.withoutNotes.value ? stripped.text : source;
      const rendered = box.createDiv();
      await MarkdownRenderer.render(this.app, markdown, rendered, scene.path, component);

      const sourceLines = source.split(/\r\n|\n|\r/);
      const contexts = sourceLineContexts(source);
      const notesByLine = new Map<number, { text: string; kind: string }>();
      const keptLines = new Set(stripped.lines.map(({ line }) => line));
      for (const note of findNotes(source)) {
        if (note.kind === 'comment') {
          if (!notesByLine.has(note.line)) notesByLine.set(note.line, { text: note.text, kind: 'note' });
        } else if (isLineNoteKind(note.kind) && note.line > 0 && keptLines.has(note.line - 1)) {
          // Un encadré de note placé sous une ligne la complète dans la relecture.
          const target = note.line - 1;
          if (!notesByLine.has(target)) notesByLine.set(target, { text: note.text, kind: note.kind });
        }
      }
      const editable = canSetLineNotes(source);
      const lines: ReaderLine[] = stripped.lines.map(({ text, line }) => {
        const lineNote = notesByLine.get(line);
        return {
          text,
          rawText: sourceLines[line] ?? '',
          fileLine: block.lines[line] ?? null,
          filePath: scene.path,
          note: lineNote?.text ?? null,
          noteKind: lineNote?.kind ?? 'note',
          editable: editable[line] ?? false,
          context: contexts[line],
        };
      });
      decorateReaderLines(rendered, lines, {
        showNotes: !this.withoutNotes.value,
        onSave: (line, expectedText, note, kind) => this.saveLineNote(scene, line, expectedText, note, contents.get(scene.path)!, kind),
        onError: error => notifyFailure('Modification de la note', error),
      });
    }
    if (focusLine) {
      const target = [...el.querySelectorAll<HTMLElement>('.theatre-line-note-add')]
        .find(button => button.dataset.line === focusLine && (button.dataset.file ?? '') === focusFile);
      target?.focus();
    }
  }

  /** Écrit la note à la ligne affichée, sans écraser une modification entre-temps. */
  private async saveLineNote(file: TFile, line: number, expectedText: string, note: string, expectedContent: string, kind = 'note'): Promise<void> {
    // Ne jamais écrire par-dessus une frappe encore présente dans un éditeur ouvert.
    await saveOpenViews(this.app, [file]);
    await this.app.vault.process(file, content => {
      if (content !== expectedContent) throw new Error('La ligne a changé depuis l’affichage. Actualisez la relecture.');
      const lines = content.split(/\r\n|\n|\r/);
      if (lines[line]?.trim() !== expectedText.trim()) {
        throw new Error('La ligne a changé depuis l’affichage. Actualisez la relecture.');
      }
      return setLineCalloutNote(content, line, note, kind);
    });
    this.revision.value++;
  }
}
