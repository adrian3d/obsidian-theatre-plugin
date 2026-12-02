import { debounce, editorInfoField } from 'obsidian';
import { StateEffect, type Extension, type Line, type Range } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import type { TheatreHost } from '../host';
import { LABEL_RE } from '../parser';
import { findSuspiciousNames, type NameIssue } from '../cast';
import { malformedReplique, nameIssueMessage } from '../lint';
import { isTheatreDoc, lineKinds, type EditorLineKind } from './context';

type DecorationsHost = Pick<TheatreHost, 'app' | 'settings' | 'characters' | 'hues'>;

export const refreshDecorations = StateEffect.define<null>();

const LINE = {
  replique:   Decoration.line({ class: 'theatre-line-replique' }),
  suite:      Decoration.line({ class: 'theatre-line-suite' }),
  didascalie: Decoration.line({ class: 'theatre-line-didascalie' }),
};

export function theatreDecorations(host: DecorationsHost): Extension {
  return ViewPlugin.fromClass(class {
    decorations: DecorationSet;
    private theatre: boolean;
    private issues    = new Map<string, NameIssue>();
    private issuesKey = '[]';
    private destroyed = false;
    private loadIssues = debounce(() => void this.refreshIssues(), 500, true);
    private offHues: () => void;

    constructor(private view: EditorView) {
      this.theatre     = isTheatreDoc(host.app, view.state);
      this.decorations = this.build();
      this.loadIssues();
      this.offHues     = host.hues.changed.on(() => this.view.dispatch({ effects: refreshDecorations.of(null) }));
    }

    update(u: ViewUpdate): void {
      if (u.docChanged) {
        this.theatre = isTheatreDoc(host.app, u.state);
        this.loadIssues();
      }
      const refreshed = u.transactions.some(tr => tr.effects.some(e => e.is(refreshDecorations)));
      if (u.docChanged || u.viewportChanged || refreshed) this.decorations = this.build();
    }

    destroy(): void {
      this.destroyed = true;
      this.loadIssues.cancel();
      this.offHues();
    }

    private async refreshIssues(): Promise<void> {
      const file = this.view.state.field(editorInfoField, false)?.file;
      let issues = new Map<string, NameIssue>();
      if (file && host.settings.lint && this.theatre) {
        const cast = await host.characters.playCast(file, this.view.state.doc.toString());
        issues = findSuspiciousNames(cast.counts, cast.cast);
      }
      if (this.destroyed) return;
      const key = JSON.stringify([...issues]);
      if (key === this.issuesKey) return;
      this.issues    = issues;
      this.issuesKey = key;
      this.view.dispatch({ effects: refreshDecorations.of(null) });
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
      const { editorFormatting: formatting, characterColors: colors } = host.settings;
      const lint = host.settings.lint && this.theatre;

      if (kind === 'character') {
        if (formatting) decos.push(LINE.replique.range(line.from));
        const m = line.text.match(LABEL_RE);
        if (!m) return;
        const name  = m[2].trim();
        const issue = lint ? this.issues.get(name) : undefined;
        const classes: string[] = [];
        const attributes: Record<string, string> = {};
        if (formatting) classes.push('theatre-name');
        if (formatting && colors) {
          classes.push('theatre-colored');
          attributes.style = `--theatre-hue: ${host.hues.hueOf(this.view.state.field(editorInfoField, false)?.file ?? null, name)}`;
        }
        if (issue) {
          classes.push('theatre-lint', `theatre-lint-${issue.kind}`);
          attributes.title = nameIssueMessage(name, issue);
        }
        if (classes.length) {
          decos.push(Decoration.mark({ class: classes.join(' '), attributes })
            .range(line.from + m[1].length, line.from + m[0].length));
        }
        return;
      }

      if (formatting && kind === 'continuation') decos.push(LINE.suite.range(line.from));
      if (formatting && kind === 'stage')        decos.push(LINE.didascalie.range(line.from));

      if (lint && (kind === 'text' || kind === 'continuation')) {
        const issue = malformedReplique(line.text);
        if (issue) {
          decos.push(Decoration.mark({ class: 'theatre-lint theatre-lint-malformed', attributes: { title: issue.message } })
            .range(line.from + issue.from, line.from + issue.to));
        }
      }
    }
  }, { decorations: v => v.decorations });
}
