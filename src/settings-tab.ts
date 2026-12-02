import { PluginSettingTab, Setting, type App, type Plugin } from 'obsidian';
import type { TheatreHost } from './host';
import type { TheatreSettings } from './types';
import { nameKey } from './cast';

type ToggleKey = 'editorFormatting' | 'characterColors' | 'lint' | 'frenchQuotes' | 'exportTypography' | 'statusBar';
type NumberKey = 'wordsPerMinute' | 'dailyWordGoal';

export class TheatreSettingTab extends PluginSettingTab {
  constructor(app: App, plugin: Plugin, private host: TheatreHost) {
    super(app, plugin);
  }

  private get settings(): TheatreSettings {
    return this.host.settings;
  }

  private toggle(name: string, desc: string, key: ToggleKey, after: () => void = () => this.host.refreshEditorExtensions()): void {
    new Setting(this.containerEl)
      .setName(name)
      .setDesc(desc)
      .addToggle(t => t
        .setValue(this.settings[key])
        .onChange(async v => {
          this.settings[key] = v;
          await this.host.saveSettings();
          after();
        }));
  }

  /** Une saisie invalide est ignorée : la valeur précédente reste en vigueur. */
  private number(name: string, desc: string, key: NumberKey, min: number): void {
    new Setting(this.containerEl)
      .setName(name)
      .setDesc(desc)
      .addText(t => t
        .setPlaceholder(key === 'wordsPerMinute' ? '130' : '0')
        .setValue(String(this.settings[key]))
        .onChange(async v => {
          const n = parseInt(v, 10);
          if (!Number.isFinite(n) || n < min) return;
          this.settings[key] = n;
          await this.host.saveSettings();
          this.host.statusBar?.request();
        }));
  }

  private heading(name: string): void {
    new Setting(this.containerEl).setName(name).setHeading();
  }

  display(): void {
    this.containerEl.empty();
    this.writingSection();
    this.charactersSection();
    this.statsSection();
    this.exportSection();
  }

  private writingSection(): void {
    this.heading('Écriture');
    this.toggle('Mise en forme dans l’éditeur',
      'Noms des personnages, didascalies et vers mis en forme pendant la frappe (Aperçu en direct et mode Source).',
      'editorFormatting');
    this.toggle('Une couleur par personnage',
      'Chaque nom de personnage garde la même couleur, dans l’éditeur comme en lecture.',
      'characterColors');
    this.toggle('Vérifications',
      'Souligne les noms proches d’un autre (faute de frappe probable), absents de la distribution, '
      + 'et les répliques mal formées.',
      'lint');
    this.toggle('Guillemets français à la frappe',
      'Dans une pièce, " devient « ou » selon le contexte, avec les espaces insécables.',
      'frenchQuotes');
  }

  private charactersSection(): void {
    this.heading('Personnages');
    new Setting(this.containerEl)
      .setName('Détection automatique des personnages')
      .setDesc('Propose à la saisie les personnages trouvés dans toutes les scènes de la pièce.')
      .addToggle(t => t
        .setValue(this.settings.autoDetectCharacters)
        .onChange(async v => { this.settings.autoDetectCharacters = v; await this.host.saveSettings(); }));

    new Setting(this.containerEl)
      .setName('Personnages fixes')
      .setDesc('Proposés dans toutes les pièces (un par ligne). Pour une seule pièce, déclarez plutôt '
        + 'personnages: dans ses propriétés (index.md ou fichier de la pièce).')
      .addTextArea(t => {
        t.setPlaceholder('HAMLET\nOPHÉLIE\nGERTRUDE')
          .setValue(this.settings.characters.join('\n'))
          .onChange(async v => {
            this.settings.characters = v.split('\n').filter(s => s.trim()).map(nameKey);
            await this.host.saveSettings();
          });
        t.inputEl.rows = 8;
        t.inputEl.addClass('theatre-settings-textarea');
      });
  }

  private statsSection(): void {
    this.heading('Statistiques');
    this.toggle('Barre d’état',
      'Affiche la scène en cours, son nombre de répliques et sa durée estimée ; la pièce entière au survol.',
      'statusBar', () => this.host.statusBar?.request());
    this.number('Débit de parole',
      'Mots prononcés par minute, pour estimer la durée des scènes et de la pièce.',
      'wordsPerMinute', 1);
    this.number('Objectif quotidien',
      'Mots à écrire par jour dans vos pièces (0 : pas d’objectif). Progression dans la barre d’état '
      + 'et historique dans le panneau des statistiques.',
      'dailyWordGoal', 0);
  }

  private exportSection(): void {
    this.heading('Export ODT, PDF et EPUB');
    new Setting(this.containerEl)
      .setName('Auteur')
      .setDesc('Proposé à la création d’une pièce, qui le garde dans sa propriété auteur: (page de titre et métadonnées de l’export).')
      .addText(t => t
        .setPlaceholder('Votre nom')
        .setValue(this.settings.authorName)
        .onChange(async v => { this.settings.authorName = v; await this.host.saveSettings(); }));
    this.toggle('Typographie française par défaut',
      'Case de la fenêtre d’export, qui retient le dernier choix : « », espaces insécables avant ; : ! ?, points de suspension, apostrophes courbes.',
      'exportTypography', () => undefined);
  }
}
