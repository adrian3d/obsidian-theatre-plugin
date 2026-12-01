import type { Extension, Line, Range } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import type TheatreWriterPlugin from '../main';
import { LABEL_RE } from '../parser';
import { hueFor } from '../cast';
import { lineKinds, type EditorLineKind } from './context';

const LINE = {
  replique:   Decoration.line({ class: 'theatre-line-replique' }),
  suite:      Decoration.line({ class: 'theatre-line-suite' }),
  didascalie: Decoration.line({ class: 'theatre-line-didascalie' }),
};

export function theatreDecorations(plugin: TheatreWriterPlugin): Extension {
  return ViewPlugin.fromClass(class {
    decorations: DecorationSet;

    constructor(private view: EditorView) {
      this.decorations = this.build();
    }

    update(u: ViewUpdate): void {
      if (u.docChanged || u.viewportChanged) this.decorations = this.build();
    }

    private build(): DecorationSet {
      const { doc } = this.view.state;
      const decos: Range<Decoration>[] = [];
      const seen = new Set<number>();

      for (const { from, to } of this.view.visibleRanges) {
        const first = doc.lineAt(from).number;
        const last  = doc.lineAt(to).number;
        const kinds = lineKinds(doc, first, last);
        for (let n = first; n <= last; n++) {
          if (seen.has(n)) continue;
          seen.add(n);
          this.decorateLine(doc.line(n), kinds[n - first], decos);
        }
      }
      return Decoration.set(decos, true);
    }

    private decorateLine(line: Line, kind: EditorLineKind, decos: Range<Decoration>[]): void {
      if (kind === 'character') {
        decos.push(LINE.replique.range(line.from));
        const m = line.text.match(LABEL_RE);
        if (!m) return;
        const colored = plugin.settings.characterColors;
        decos.push(Decoration.mark({
          class:      colored ? 'theatre-name theatre-colored' : 'theatre-name',
          attributes: colored ? { style: `--theatre-hue: ${hueFor(m[2].trim())}` } : {},
        }).range(line.from + m[1].length, line.from + m[0].length));
        return;
      }
      if (kind === 'continuation') decos.push(LINE.suite.range(line.from));
      if (kind === 'stage')        decos.push(LINE.didascalie.range(line.from));
    }
  }, { decorations: v => v.decorations });
}
