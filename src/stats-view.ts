import { ItemView, WorkspaceLeaf } from 'obsidian';
import type TheatreWriterPlugin from './main';
import { countCharacterLines } from './parser';
import { tryAssembleFullPlay } from './assembler';

export const STATS_VIEW_TYPE = 'theatre-stats-view';

export class TheatreStatsView extends ItemView {
  plugin: TheatreWriterPlugin;
  private refreshGen = 0; // compteur de génération pour annuler les rendus obsolètes

  constructor(leaf: WorkspaceLeaf, plugin: TheatreWriterPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType()    { return STATS_VIEW_TYPE; }
  getDisplayText() { return 'Théâtre – Stats'; }
  getIcon()        { return 'bar-chart-2'; }

  async onOpen() { await this.refresh(); }

  async refresh(): Promise<void> {
    const gen  = ++this.refreshGen; // identifiant unique de cet appel
    const root = this.containerEl.children[1] as HTMLElement;
    root.empty();
    root.createEl('h4', { text: '🎭 Répliques par personnage' });

    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== 'md') {
      root.createEl('p', { text: 'Ouvrez un fichier de pièce.', cls: 'theatre-no-data' });
      return;
    }

    // Sur index.md : assemble la pièce entière. Sur une scène : fichier seul.
    const isIndex = file.name === 'index.md';
    const assembled = isIndex ? await tryAssembleFullPlay(this.app, file) : null;
    if (gen !== this.refreshGen) return; // un appel plus récent a pris le relais

    const content = assembled?.content ?? await this.app.vault.read(file);
    if (gen !== this.refreshGen) return;

    // Libellé de la source
    root.createEl('p', {
      text: assembled ? `📖 ${assembled.title}` : `📄 ${file.basename}`,
      cls: 'theatre-source-label',
    });

    const stats = countCharacterLines(content);

    if (stats.size === 0) {
      root.createEl('p', {
        text: 'Aucune réplique trouvée. Utilisez **NOM :** pour marquer les répliques.',
        cls: 'theatre-no-data',
      });
      return;
    }

    const sorted = [...stats.entries()].sort((a, b) => b[1] - a[1]);
    const total  = sorted.reduce((s, [, c]) => s + c, 0);
    const max    = sorted[0][1];

    const table = root.createEl('table', { cls: 'theatre-stats-table' });

    const hrow = table.createEl('thead').createEl('tr');
    hrow.createEl('th', { text: 'Personnage' });
    hrow.createEl('th', { text: '#',  attr: { style: 'text-align:right' } });
    hrow.createEl('th', { text: '%',  attr: { style: 'text-align:right' } });
    hrow.createEl('th', { text: '',   attr: { style: 'width:90px' } });

    const tbody = table.createEl('tbody');
    for (const [name, count] of sorted) {
      const row = tbody.createEl('tr');
      row.createEl('td', { text: name, cls: 'theatre-stat-name' });
      row.createEl('td', { text: String(count), attr: { style: 'text-align:right;font-variant-numeric:tabular-nums' } });
      row.createEl('td', { text: `${Math.round((count / total) * 100)}%`, attr: { style: 'text-align:right;color:var(--text-muted)' } });

      const barTd = row.createEl('td', { attr: { style: 'padding-left:8px' } });
      const bg    = barTd.createEl('div', { cls: 'theatre-bar-bg' });
      const fill  = bg.createEl('div',   { cls: 'theatre-bar-fill' });
      fill.style.width = `${Math.round((count / max) * 100)}%`;
    }

    root.createEl('p', {
      text: `Total : ${total} réplique${total > 1 ? 's' : ''}`,
      cls: 'theatre-total',
    });

    const btn = root.createEl('button', { text: '↻ Actualiser', cls: 'theatre-refresh-btn' });
    btn.addEventListener('click', () => this.refresh());
  }
}
