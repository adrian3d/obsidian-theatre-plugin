import { MarkdownView, debounce } from 'obsidian';
import type { TheatreHost } from './host';
import { characterStats, formatDuration, sceneAt, totals } from './stats';

type StatusBarHost = Pick<TheatreHost, 'app' | 'settings' | 'characters' | 'writing'>;

const fr = (n: number) => n.toLocaleString('fr-FR');

export class TheatreStatusBar {
  private schedule = debounce(() => void this.update(), 300, true);

  constructor(private host: StatusBarHost, private el: HTMLElement) {
    el.addClass('theatre-status');
    el.setAttr('data-tooltip-position', 'top');
    el.toggle(false);
  }

  request(): void {
    this.schedule();
  }

  private async update(): Promise<void> {
    const { settings, app } = this.host;
    const view = app.workspace.getActiveViewOfType(MarkdownView);
    if (!view?.file) {
      this.el.toggle(false);
      return;
    }

    const content = view.editor.getValue();
    const cast    = await this.host.characters.playCast(view.file, content);
    const isPlay  = cast.replies > 0 || cast.play.indexed;
    // Le décompte des mots écrits tourne même barre d'état masquée.
    if (isPlay) this.host.writing.observe(view.file.path, content);
    if (!settings.statusBar || !isPlay) {
      this.el.toggle(false);
      return;
    }

    const lines = content.split('\n');
    const span  = sceneAt(lines, view.editor.getCursor().line);
    const scene = totals(characterStats(lines.slice(span.from, span.to).join('\n')));
    const wpm   = settings.wordsPerMinute;

    const goal  = settings.dailyWordGoal;
    const today = this.host.writing.today();
    const goalText = goal > 0 ? ` · ${fr(today)}/${fr(goal)} mots${today >= goal ? ' ✓' : ''}` : '';

    this.el.setText(`🎭 ${span.title ?? view.file.basename} · ${fr(scene.replies)} répl. · ≈ ${formatDuration(scene.words, wpm)}${goalText}`);
    this.el.setAttr('aria-label',
      `Pièce : ${fr(cast.replies)} répliques · ${fr(cast.words)} mots · ≈ ${formatDuration(cast.words, wpm)}`
      + ` (à ${wpm} mots/min)\nAujourd’hui : ${fr(today)} mots écrits`);
    this.el.toggle(true);
  }
}
