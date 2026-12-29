import { MarkdownView, debounce } from 'obsidian';
import type { TheatreHost } from './host';
import { count, plural } from './plural';
import { characterStats, formatDuration, sceneAt, totals } from './stats';

type StatusBarHost = Pick<TheatreHost, 'app' | 'settings' | 'characters' | 'writing'>;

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
    const sceneFile = !!cast.play.root && cast.play.files.some(f => f.path === view.file?.path);
    // Hors d'une scène (index de la pièce, page de titre), la barre compte la pièce entière.
    // Une scène découpée sans titre ### utilise son nom de fichier comme libellé.
    const shown = span.title || sceneFile
      ? { label: span.title ?? view.file.basename, ...totals(characterStats(lines.slice(span.from, span.to).join('\n'))) }
      : { label: cast.play.root?.name ?? view.file.basename, replies: cast.replies, words: cast.words };
    const wpm   = settings.wordsPerMinute;

    const goal  = settings.dailyWordGoal;
    const today = this.host.writing.today();
    const goalText = goal > 0 ? ` · ${count(today)}/${count(goal)} mots${today >= goal ? ' ✓' : ''}` : '';

    this.el.setText(`🎭 ${shown.label} · ${count(shown.replies)} répl. · ≈ ${formatDuration(shown.words, wpm)}${goalText}`);
    this.el.setAttr('aria-label',
      `Pièce : ${plural(cast.replies, 'réplique')} · ${plural(cast.words, 'mot')} · ≈ ${formatDuration(cast.words, wpm)}`
      + ` (à ${wpm} mots/min)\nAujourd’hui : ${plural(today, 'mot écrit', 'mots écrits')}`);
    this.el.toggle(true);
  }
}
