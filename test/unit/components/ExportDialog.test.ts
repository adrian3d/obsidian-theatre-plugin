import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import ExportDialog from '../../../src/components/ExportDialog.vue';
import { DEFAULT_LAYOUT, LAYOUT_PRESETS, type LayoutOptions, type SavedLayout } from '../../../src/layout';
import type { ExportOptions } from '../../../src/script';

type BrowseResult = { dir: string; filename?: string } | null;

interface Overrides {
  format?: 'odt' | 'pdf' | 'epub';
  initialFilename?: string;
  initialDir?: string;
  hasCast?: boolean;
  initialTypography?: boolean;
  initialLayout?: LayoutOptions;
  initialSaved?: SavedLayout[];
  initialSceneCast?: boolean | null;
  initialCharacterList?: boolean | null;
  initialOrder?: ExportOptions['characterListOrder'] | null;
  roles?: string[];
  initialRole?: string | null;
  browseResult?: BrowseResult;
}

function mountDialog(o: Overrides = {}) {
  const onSaveLayouts = vi.fn<(saved: SavedLayout[]) => void>();
  const onBrowse = vi.fn(async (_dir: string, _name: string, _format: string): Promise<BrowseResult> => o.browseResult ?? null);
  const onConfirm = vi.fn<(absolutePath: string, options: ExportOptions, format: string) => void>();
  const onCancel = vi.fn();
  const wrapper = mount(ExportDialog, {
    props: {
      format:            o.format ?? 'pdf',
      initialFilename:   o.initialFilename ?? 'Hamlet',
      initialDir:        o.initialDir ?? '/home/moi/Exports',
      hasCast:           o.hasCast ?? true,
      initialTypography: o.initialTypography ?? true,
      initialLayout:     { ...(o.initialLayout ?? DEFAULT_LAYOUT) },
      initialSaved:      o.initialSaved ?? [],
      initialSceneCast:  o.initialSceneCast ?? null,
      initialCharacterList: o.initialCharacterList ?? null,
      initialOrder:      o.initialOrder ?? null,
      roles:             o.roles,
      initialRole:       o.initialRole,
      onSaveLayouts,
      onBrowse,
      onConfirm,
      onCancel,
    },
    attachTo: document.body,
  });
  return { wrapper, onSaveLayouts, onBrowse, onConfirm, onCancel };
}

const preset = (id: string) => LAYOUT_PRESETS.find(p => p.id === id)!;
const MY_LAYOUT: SavedLayout = { name: 'Mon cahier', sceneCast: true, options: { ...DEFAULT_LAYOUT, fontSize: 14, font: 'sans' } };

const filenameInput = (w: VueWrapper) => w.find('input.theatre-filename-input');
const folderInput   = (w: VueWrapper) => w.find('input.theatre-folder-input');
const cards         = (w: VueWrapper) => w.findAll('.theatre-layout-card');
const cardNames     = (w: VueWrapper) => w.findAll('.theatre-layout-card-name').map(n => n.text());
const card          = (w: VueWrapper, label: string) => cards(w).find(c => c.find('.theatre-layout-card-name').text() === label)!;
const selectedCards = (w: VueWrapper) => w.findAll('.theatre-layout-card.is-selected').map(c => c.find('.theatre-layout-card-name').text());
const description   = (w: VueWrapper) => w.find('.theatre-layout-desc').text();
const saveArea      = (w: VueWrapper) => w.find('.theatre-layout-save');
const modelName     = (w: VueWrapper) => w.find('input[placeholder="Nom du modèle"]');
const saveButton    = (w: VueWrapper) => saveArea(w).find('button');
const hints         = (w: VueWrapper) => w.findAll('.theatre-layout-hint').map(h => h.text());
const field         = (w: VueWrapper, label: string) =>
  w.findAll('.theatre-layout-field').find(f => f.find('span').text() === label)!;
const control       = (w: VueWrapper, label: string) => field(w, label).find('input, select');
const quad          = (w: VueWrapper, label: string, side: string) =>
  field(w, label).findAll('label').find(l => l.text().startsWith(side))!.find('input');
const option        = (w: VueWrapper, text: string) =>
  w.findAll('label.theatre-option-label').find(l => l.text().includes(text))!;
const checkbox      = (w: VueWrapper, text: string) => option(w, text).find('input');
const checked       = (w: VueWrapper, text: string) => (checkbox(w, text).element as HTMLInputElement).checked;
const hidden        = (el: { attributes: (k: string) => string | undefined }) => (el.attributes('style') ?? '').includes('display: none');
const exportButton  = (w: VueWrapper) => w.find('button.theatre-confirm-btn');
const lastOptions   = (fn: { mock: { calls: [string, ExportOptions, string][] } }) => fn.mock.calls.at(-1)![1];

describe('ExportDialog', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  describe('fichier et emplacement', () => {
    it('titre la fenêtre selon le format : « Exporter en PDF », « Exporter en ODT »', () => {
      expect(mountDialog({ format: 'pdf' }).wrapper.find('h3').text()).toBe('Exporter en PDF');
      expect(mountDialog({ format: 'odt' }).wrapper.find('h3').text()).toBe('Exporter en ODT');
    });

    it('pré-remplit le nom du fichier, son extension et le dossier', () => {
      const { wrapper } = mountDialog({ format: 'odt' });

      expect((filenameInput(wrapper).element as HTMLInputElement).value).toBe('Hamlet');
      expect(wrapper.find('.theatre-ext-label').text()).toBe('.odt');
      expect((folderInput(wrapper).element as HTMLInputElement).value).toBe('/home/moi/Exports');
    });

    it('montre le chemin complet du fichier, extension comprise', () => {
      const { wrapper } = mountDialog();

      expect(wrapper.find('.theatre-path-preview').text()).toBe('/home/moi/Exports/Hamlet.pdf');
    });

    it('met à jour le chemin affiché pendant la saisie, espaces retirés', async () => {
      const { wrapper } = mountDialog();

      await filenameInput(wrapper).setValue('  Hamlet - version courte ');
      await folderInput(wrapper).setValue(' /tmp/lecture ');

      expect(wrapper.find('.theatre-path-preview').text()).toBe('/tmp/lecture/Hamlet - version courte.pdf');
    });

    it('ne montre que le dossier quand le nom du fichier est vide', async () => {
      const { wrapper } = mountDialog();

      await filenameInput(wrapper).setValue('');

      expect(wrapper.find('.theatre-path-preview').text()).toBe('/home/moi/Exports');
    });

    it('« Parcourir… » transmet dossier et nom actuels puis reprend le dossier et le nom choisis', async () => {
      const { wrapper, onBrowse } = mountDialog({ browseResult: { dir: '/home/moi/Bureau', filename: 'Hamlet-final' } });
      await folderInput(wrapper).setValue(' /home/moi/Exports ');

      await wrapper.find('button.theatre-browse-btn').trigger('click');
      await flushPromises();

      expect(wrapper.find('button.theatre-browse-btn').text()).toBe('Parcourir…');
      expect(onBrowse).toHaveBeenCalledWith('/home/moi/Exports', 'Hamlet', 'pdf');
      expect((folderInput(wrapper).element as HTMLInputElement).value).toBe('/home/moi/Bureau');
      expect((filenameInput(wrapper).element as HTMLInputElement).value).toBe('Hamlet-final');
      expect(wrapper.find('.theatre-path-preview').text()).toBe('/home/moi/Bureau/Hamlet-final.pdf');
    });

    it('« Parcourir… » garde le nom du fichier quand seul un dossier est choisi', async () => {
      const { wrapper } = mountDialog({ browseResult: { dir: '/coffre/Exports' } });

      await wrapper.find('button.theatre-browse-btn').trigger('click');
      await flushPromises();

      expect(wrapper.find('.theatre-path-preview').text()).toBe('/coffre/Exports/Hamlet.pdf');
    });

    it('« Parcourir… » ne change rien quand le choix est annulé', async () => {
      const { wrapper } = mountDialog({ browseResult: null });

      await wrapper.find('button.theatre-browse-btn').trigger('click');
      await flushPromises();

      expect(wrapper.find('.theatre-path-preview').text()).toBe('/home/moi/Exports/Hamlet.pdf');
    });

    it('place le curseur dans le nom du fichier, texte sélectionné, peu après l\'ouverture', async () => {
      vi.useFakeTimers();
      const { wrapper } = mountDialog();

      await nextTick();
      vi.advanceTimersByTime(60);

      const input = filenameInput(wrapper).element as HTMLInputElement;
      expect(document.activeElement).toBe(input);
      expect([input.selectionStart, input.selectionEnd]).toEqual([0, 'Hamlet'.length]);
    });
  });

  describe('modèles de mise en page fournis', () => {
    it('propose cinq cartes, avec nom, sous-titre et aperçu', () => {
      const { wrapper } = mountDialog();

      expect(cardNames(wrapper)).toEqual([
        'Manuscrit de travail', 'Édition', 'Tapuscrit de soumission', 'Format anglo-saxon', 'Cahier de régie',
      ]);
      expect(wrapper.findAll('.theatre-layout-card-sub').map(s => s.text())).toEqual([
        'A4', 'Livre · A5', 'Comités de lecture · A4', 'Stage play · Lettre US', 'Répétitions · A4',
      ]);
      expect(cards(wrapper).every(c => c.find('.theatre-layout-thumb .theatre-layout-preview').exists())).toBe(true);
      expect(wrapper.find('.theatre-layout-forget').exists()).toBe(false);
    });

    it('sélectionne la carte qui correspond à la mise en page reçue, avec sa description', () => {
      const { wrapper } = mountDialog();

      expect(selectedCards(wrapper)).toEqual(['Manuscrit de travail']);
      expect(cards(wrapper).map(c => c.attributes('aria-pressed'))).toEqual(['true', 'false', 'false', 'false', 'false']);
      expect(description(wrapper)).toBe('Répliques en retrait sous le nom, didascalies centrées.');
      expect(saveArea(wrapper).exists()).toBe(false);
      expect(wrapper.find('.theatre-layout-big .theatre-layout-hint').text()).toBe('Manuscrit de travail');
    });

    it('coche les personnages présents en tête de scène quand le modèle reçu le prévoit (Édition)', () => {
      const { wrapper } = mountDialog({ initialLayout: preset('edition').options });

      expect(selectedCards(wrapper)).toEqual(['Édition']);
      expect(checked(wrapper, 'Personnages présents au début de chaque scène')).toBe(true);
    });

    it('choisir « Édition » sélectionne la carte, affiche sa description et coche les personnages présents', async () => {
      const { wrapper } = mountDialog();

      await card(wrapper, 'Édition').trigger('click');

      expect(selectedCards(wrapper)).toEqual(['Édition']);
      expect(description(wrapper)).toBe('Noms centrés en petites capitales, texte justifié, vers numérotés.');
      expect(checked(wrapper, 'Personnages présents au début de chaque scène')).toBe(true);
      expect(wrapper.find('.theatre-layout-big .theatre-layout-hint').text()).toBe('Édition');
    });

    it('choisir une carte reporte ses réglages dans le formulaire', async () => {
      const { wrapper } = mountDialog();

      await card(wrapper, 'Format anglo-saxon').trigger('click');

      expect((control(wrapper, 'Format').element as HTMLSelectElement).value).toBe('Letter');
      expect((control(wrapper, 'Police').element as HTMLSelectElement).value).toBe('mono');
      expect((quad(wrapper, 'Marges (mm)', 'gauche').element as HTMLInputElement).value).toBe('38.1');
      expect((control(wrapper, 'Numéro de page').element as HTMLSelectElement).value).toBe('top-right');
      expect(checked(wrapper, 'Chaque scène sur une nouvelle page')).toBe(true);
    });

    it('revenir au Manuscrit décoche les personnages présents', async () => {
      const { wrapper } = mountDialog();

      await card(wrapper, 'Édition').trigger('click');
      await card(wrapper, 'Manuscrit de travail').trigger('click');

      expect(checked(wrapper, 'Personnages présents au début de chaque scène')).toBe(false);
    });

    it('exporte avec les réglages et les personnages présents de la carte choisie', async () => {
      const { wrapper, onConfirm } = mountDialog();

      await card(wrapper, 'Édition').trigger('click');
      await exportButton(wrapper).trigger('click');

      expect(lastOptions(onConfirm).layout).toEqual(preset('edition').options);
      expect(lastOptions(onConfirm).includeSceneCast).toBe(true);
    });

    it('cocher les personnages présents sur le manuscrit en fait une variante personnalisée, que l’on peut enregistrer', async () => {
      const { wrapper, onSaveLayouts } = mountDialog();

      await checkbox(wrapper, 'Personnages présents au début de chaque scène').setValue(true);
      expect(selectedCards(wrapper)).toEqual([]);

      await modelName(wrapper).setValue('Manuscrit et présences');
      await saveButton(wrapper).trigger('click');

      expect(onSaveLayouts.mock.calls[0][0]).toEqual([{ name: 'Manuscrit et présences', sceneCast: true, options: DEFAULT_LAYOUT }]);
      expect(selectedCards(wrapper)).toEqual(['Manuscrit et présences']);
    });

    it('reprend le choix des personnages présents du dernier export', () => {
      const custom = mountDialog({ initialSceneCast: true }).wrapper;
      const edition = mountDialog({ initialLayout: preset('edition').options, initialSceneCast: true }).wrapper;
      const defaults = mountDialog({ initialLayout: preset('edition').options }).wrapper;

      expect((checkbox(custom, 'Personnages présents au début de chaque scène').element as HTMLInputElement).checked).toBe(true);
      expect(selectedCards(custom)).toEqual([]);
      expect(selectedCards(edition)).toEqual(['Édition']);
      expect((checkbox(defaults, 'Personnages présents au début de chaque scène').element as HTMLInputElement).checked).toBe(true);
    });
  });

  describe('mise en page personnalisée', () => {
    it('modifier un réglage désélectionne les cartes et l\'annonce « Mise en page personnalisée. »', async () => {
      const { wrapper } = mountDialog();

      await control(wrapper, 'Taille (pt)').setValue('13');

      expect(selectedCards(wrapper)).toEqual([]);
      expect(cards(wrapper).map(c => c.attributes('aria-pressed'))).toEqual(['false', 'false', 'false', 'false', 'false']);
      expect(description(wrapper)).toBe('Mise en page personnalisée.');
      expect(wrapper.find('.theatre-layout-big .theatre-layout-hint').text()).toBe('Personnalisée');
    });

    it('une mise en page reçue qui ne correspond à aucun modèle est personnalisée dès l\'ouverture', () => {
      const { wrapper } = mountDialog({ initialLayout: { ...DEFAULT_LAYOUT, fontSize: 13 } });

      expect(selectedCards(wrapper)).toEqual([]);
      expect(description(wrapper)).toBe('Mise en page personnalisée.');
      expect(saveArea(wrapper).exists()).toBe(true);
    });

    it('propose le champ « Nom du modèle » et le bouton « Enregistrer comme modèle », inactif sans nom', async () => {
      const { wrapper } = mountDialog();

      await checkbox(wrapper, 'Texte justifié').setValue(true);

      expect(modelName(wrapper).exists()).toBe(true);
      expect((modelName(wrapper).element as HTMLInputElement).value).toBe('');
      expect(saveButton(wrapper).text()).toBe('Enregistrer comme modèle');
      expect((saveButton(wrapper).element as HTMLButtonElement).disabled).toBe(true);
    });

    it('revenir aux réglages d\'un modèle fourni le resélectionne et retire le champ du nom', async () => {
      const { wrapper } = mountDialog();

      await control(wrapper, 'Taille (pt)').setValue('13');
      await control(wrapper, 'Taille (pt)').setValue('12');

      expect(selectedCards(wrapper)).toEqual(['Manuscrit de travail']);
      expect(saveArea(wrapper).exists()).toBe(false);
    });

    it.each(['Édition', '  manuscrit de TRAVAIL '])('refuse le nom réservé « %s » d\'un modèle fourni', async name => {
      const { wrapper, onSaveLayouts } = mountDialog();
      await control(wrapper, 'Taille (pt)').setValue('13');

      await modelName(wrapper).setValue(name);
      await modelName(wrapper).trigger('keydown', { key: 'Enter' });
      await saveButton(wrapper).trigger('click');

      expect(hints(wrapper)).toContain('Ce nom est celui d’un modèle fourni.');
      expect((saveButton(wrapper).element as HTMLButtonElement).disabled).toBe(true);
      expect(onSaveLayouts).not.toHaveBeenCalled();
    });

    it('n\'affiche pas l\'avertissement de nom réservé pour un nom libre', async () => {
      const { wrapper } = mountDialog();
      await control(wrapper, 'Taille (pt)').setValue('13');

      await modelName(wrapper).setValue('Mon édition');

      expect(hints(wrapper)).not.toContain('Ce nom est celui d’un modèle fourni.');
      expect((saveButton(wrapper).element as HTMLButtonElement).disabled).toBe(false);
    });

    it('enregistre le modèle « Mon cahier » : liste transmise, carte ajoutée et sélectionnée', async () => {
      const { wrapper, onSaveLayouts } = mountDialog();
      await control(wrapper, 'Taille (pt)').setValue('13');
      await checkbox(wrapper, 'Personnages présents au début de chaque scène').setValue(true);

      await modelName(wrapper).setValue('  Mon cahier ');
      await saveButton(wrapper).trigger('click');

      expect(onSaveLayouts).toHaveBeenCalledOnce();
      expect(onSaveLayouts).toHaveBeenCalledWith([
        { name: 'Mon cahier', sceneCast: true, options: { ...DEFAULT_LAYOUT, fontSize: 13 } },
      ]);
      expect(cardNames(wrapper)).toHaveLength(6);
      expect(cardNames(wrapper)[5]).toBe('Mon cahier');
      expect(card(wrapper, 'Mon cahier').find('.theatre-layout-card-sub').text()).toBe('Mon modèle · A4');
      expect(selectedCards(wrapper)).toEqual(['Mon cahier']);
      expect(description(wrapper)).toBe('Modèle enregistré.');
      expect(saveArea(wrapper).exists()).toBe(false);
    });

    it('enregistre le modèle avec Entrée dans le nom', async () => {
      const { wrapper, onSaveLayouts } = mountDialog();
      await control(wrapper, 'Format').setValue('A5');

      await modelName(wrapper).setValue('Poche');
      await modelName(wrapper).trigger('keydown', { key: 'Enter' });

      expect(onSaveLayouts).toHaveBeenCalledWith([
        { name: 'Poche', sceneCast: false, options: { ...DEFAULT_LAYOUT, pageSize: 'A5' } },
      ]);
      expect(card(wrapper, 'Poche').find('.theatre-layout-card-sub').text()).toBe('Mon modèle · A5');
    });

    it('ajoute le nouveau modèle après ceux déjà enregistrés, sans modifier la liste reçue', async () => {
      const initialSaved = [MY_LAYOUT];
      const { wrapper, onSaveLayouts } = mountDialog({ initialSaved });
      await control(wrapper, 'Taille (pt)').setValue('11');

      await modelName(wrapper).setValue('Lecture');
      await saveButton(wrapper).trigger('click');

      expect(onSaveLayouts.mock.calls[0][0].map(s => s.name)).toEqual(['Mon cahier', 'Lecture']);
      expect(initialSaved).toEqual([MY_LAYOUT]);
      expect(cardNames(wrapper).slice(5)).toEqual(['Mon cahier', 'Lecture']);
    });

    it('enregistre des réglages numériques vides ou négatifs avec les valeurs du manuscrit', async () => {
      const { wrapper, onSaveLayouts } = mountDialog();
      await quad(wrapper, 'Marges (mm)', 'haut').setValue('');
      await quad(wrapper, 'Marges (mm)', 'bas').setValue('-4');

      await modelName(wrapper).setValue('Sans marges');
      await saveButton(wrapper).trigger('click');

      const options = onSaveLayouts.mock.calls[0][0][0].options;
      expect([options.marginTop, options.marginBottom]).toEqual([30, 25]);
    });

    it('après l\'enregistrement d\'un réglage invalide, le formulaire reprend la valeur corrigée et la carte est sélectionnée', async () => {
      const { wrapper } = mountDialog();
      await control(wrapper, 'Taille (pt)').setValue('13');
      await quad(wrapper, 'Marges (mm)', 'haut').setValue('');

      await modelName(wrapper).setValue('Trou');
      await saveButton(wrapper).trigger('click');

      expect((quad(wrapper, 'Marges (mm)', 'haut').element as HTMLInputElement).value).toBe('30');
      expect(selectedCards(wrapper)).toEqual(['Trou']);
      expect(saveArea(wrapper).exists()).toBe(false);
    });
  });

  describe('modèles enregistrés', () => {
    it('ajoute une carte par modèle enregistré, avec un bouton × de suppression', () => {
      const { wrapper } = mountDialog({ initialSaved: [MY_LAYOUT] });

      expect(cardNames(wrapper)).toEqual([
        'Manuscrit de travail', 'Édition', 'Tapuscrit de soumission', 'Format anglo-saxon', 'Cahier de régie', 'Mon cahier',
      ]);
      expect(card(wrapper, 'Mon cahier').find('.theatre-layout-card-sub').text()).toBe('Mon modèle · A4');
      const forget = wrapper.findAll('.theatre-layout-forget');
      expect(forget).toHaveLength(1);
      expect(forget[0].text()).toBe('×');
      expect(forget[0].attributes('aria-label')).toBe('Supprimer le modèle Mon cahier');
      expect(forget[0].attributes('title')).toBe('Supprimer le modèle Mon cahier');
    });

    it('complète un modèle enregistré incomplet avec les réglages du manuscrit', async () => {
      const { wrapper, onConfirm } = mountDialog({ initialSaved: [{ name: 'Ancien', sceneCast: false, options: { fontSize: 11 } }] });

      await card(wrapper, 'Ancien').trigger('click');
      await exportButton(wrapper).trigger('click');

      expect(lastOptions(onConfirm).layout).toEqual({ ...DEFAULT_LAYOUT, fontSize: 11 });
    });

    it('choisir un modèle enregistré applique ses réglages et sa case des personnages présents', async () => {
      const { wrapper, onConfirm } = mountDialog({ initialSaved: [MY_LAYOUT] });

      await card(wrapper, 'Mon cahier').trigger('click');
      await exportButton(wrapper).trigger('click');

      expect(selectedCards(wrapper)).toEqual(['Mon cahier']);
      expect(description(wrapper)).toBe('Modèle enregistré.');
      expect(checked(wrapper, 'Personnages présents au début de chaque scène')).toBe(true);
      expect(lastOptions(onConfirm).layout).toEqual(MY_LAYOUT.options);
    });

    it('retoucher un modèle enregistré pré-remplit son nom et propose « Remplacer le modèle »', async () => {
      const { wrapper } = mountDialog({ initialSaved: [MY_LAYOUT] });

      await card(wrapper, 'Mon cahier').trigger('click');
      await control(wrapper, 'Taille (pt)').setValue('15');

      expect((modelName(wrapper).element as HTMLInputElement).value).toBe('Mon cahier');
      expect(saveButton(wrapper).text()).toBe('Remplacer le modèle');
      expect((saveButton(wrapper).element as HTMLButtonElement).disabled).toBe(false);
    });

    it('remplacer le modèle met à jour ses réglages à sa place dans la liste', async () => {
      const other: SavedLayout = { name: 'Autre', sceneCast: false, options: { ...DEFAULT_LAYOUT, font: 'mono' } };
      const { wrapper, onSaveLayouts } = mountDialog({ initialSaved: [MY_LAYOUT, other] });

      await card(wrapper, 'Mon cahier').trigger('click');
      await control(wrapper, 'Taille (pt)').setValue('15');
      await saveButton(wrapper).trigger('click');

      expect(onSaveLayouts).toHaveBeenCalledWith([
        { name: 'Mon cahier', sceneCast: true, options: { ...MY_LAYOUT.options, fontSize: 15 } },
        other,
      ]);
      expect(cardNames(wrapper).slice(5)).toEqual(['Mon cahier', 'Autre']);
      expect(selectedCards(wrapper)).toEqual(['Mon cahier']);
    });

    it('propose aussi de remplacer quand le nom saisi est celui d\'un modèle enregistré, sans tenir compte de la casse', async () => {
      const { wrapper, onSaveLayouts } = mountDialog({ initialSaved: [MY_LAYOUT] });
      await control(wrapper, 'Taille (pt)').setValue('9');

      await modelName(wrapper).setValue('MON CAHIER');
      await saveButton(wrapper).trigger('click');

      expect(onSaveLayouts.mock.calls[0][0]).toEqual([
        { name: 'Mon cahier', sceneCast: false, options: { ...DEFAULT_LAYOUT, fontSize: 9 } },
      ]);
    });

    it('la mise en page reçue égale à un modèle enregistré le sélectionne ; la retoucher propose de le remplacer', async () => {
      const { wrapper } = mountDialog({ initialSaved: [MY_LAYOUT], initialLayout: { ...DEFAULT_LAYOUT, ...MY_LAYOUT.options } });

      const selectedAtOpening = selectedCards(wrapper);
      const sceneCastAtOpening = checked(wrapper, 'Personnages présents au début de chaque scène');
      await control(wrapper, 'Interligne').setValue('2');

      expect(selectedAtOpening).toEqual(['Mon cahier']);
      expect(sceneCastAtOpening).toBe(true);
      expect((modelName(wrapper).element as HTMLInputElement).value).toBe('Mon cahier');
      expect(saveButton(wrapper).text()).toBe('Remplacer le modèle');
    });

    it('choisir ensuite un modèle fourni vide le nom proposé', async () => {
      const { wrapper } = mountDialog({ initialSaved: [MY_LAYOUT] });

      await card(wrapper, 'Mon cahier').trigger('click');
      await card(wrapper, 'Édition').trigger('click');
      await control(wrapper, 'Taille (pt)').setValue('11');

      expect((modelName(wrapper).element as HTMLInputElement).value).toBe('');
      expect(saveButton(wrapper).text()).toBe('Enregistrer comme modèle');
    });

    it('× supprime le modèle : liste transmise sans lui et carte retirée', async () => {
      const other: SavedLayout = { name: 'Autre', sceneCast: false, options: { ...DEFAULT_LAYOUT, font: 'mono' } };
      const { wrapper, onSaveLayouts } = mountDialog({ initialSaved: [MY_LAYOUT, other] });

      await wrapper.find('[aria-label="Supprimer le modèle Mon cahier"]').trigger('click');

      expect(onSaveLayouts).toHaveBeenCalledWith([other]);
      expect(cardNames(wrapper).slice(5)).toEqual(['Autre']);
    });

    it('supprimer le modèle en cours rend la mise en page personnalisée, son nom pré-rempli', async () => {
      const { wrapper, onSaveLayouts } = mountDialog({ initialSaved: [MY_LAYOUT] });
      await card(wrapper, 'Mon cahier').trigger('click');

      await wrapper.find('.theatre-layout-forget').trigger('click');

      expect(onSaveLayouts).toHaveBeenCalledWith([]);
      expect(description(wrapper)).toBe('Mise en page personnalisée.');
      expect((modelName(wrapper).element as HTMLInputElement).value).toBe('Mon cahier');
      expect(saveButton(wrapper).text()).toBe('Enregistrer comme modèle');
    });

    it('supprimer un modèle ne change pas la mise en page en cours', async () => {
      const { wrapper, onConfirm } = mountDialog({ initialSaved: [MY_LAYOUT] });
      await card(wrapper, 'Mon cahier').trigger('click');

      await wrapper.find('.theatre-layout-forget').trigger('click');
      await exportButton(wrapper).trigger('click');

      expect(lastOptions(onConfirm).layout).toEqual(MY_LAYOUT.options);
    });
  });

  describe('export', () => {
    it('transmet le chemin sans extension et les options par défaut', async () => {
      const { wrapper, onConfirm } = mountDialog();

      await exportButton(wrapper).trigger('click');

      expect(exportButton(wrapper).text()).toBe('Exporter');
      expect(onConfirm).toHaveBeenCalledOnce();
      expect(onConfirm).toHaveBeenCalledWith('/home/moi/Exports/Hamlet', {
        includeCharacterList: true,
        characterListOrder:   'cast',
        includeSceneCast:     false,
        frenchTypography:     true,
        layout:               DEFAULT_LAYOUT,
        role:                 null,
      }, 'pdf');
    });

    it('nettoie nom et dossier et joint le chemin : « /tmp/lecture/ » + « Hamlet court »', async () => {
      const { wrapper, onConfirm } = mountDialog();

      await filenameInput(wrapper).setValue('  Hamlet court ');
      await folderInput(wrapper).setValue(' /tmp/lecture/ ');
      await exportButton(wrapper).trigger('click');

      expect(onConfirm.mock.calls[0][0]).toBe('/tmp/lecture/Hamlet court');
    });

    it('exporte avec Entrée dans le nom du fichier', async () => {
      const { wrapper, onConfirm, onCancel } = mountDialog();

      await filenameInput(wrapper).trigger('keydown', { key: 'Enter' });

      expect(onConfirm).toHaveBeenCalledOnce();
      expect(onCancel).not.toHaveBeenCalled();
    });

    it('annule avec Échap dans le nom du fichier', async () => {
      const { wrapper, onConfirm, onCancel } = mountDialog();

      await filenameInput(wrapper).trigger('keydown', { key: 'Escape' });

      expect(onCancel).toHaveBeenCalledOnce();
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it('annule par le bouton « Annuler »', async () => {
      const { wrapper, onConfirm, onCancel } = mountDialog();

      await wrapper.find('button.theatre-cancel-btn').trigger('click');

      expect(wrapper.find('button.theatre-cancel-btn').text()).toBe('Annuler');
      expect(onCancel).toHaveBeenCalledOnce();
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it('désactive « Exporter » sans nom de fichier, et Entrée n\'exporte pas', async () => {
      const { wrapper, onConfirm } = mountDialog();
      await filenameInput(wrapper).setValue('  ');

      await filenameInput(wrapper).trigger('keydown', { key: 'Enter' });

      expect(exportButton(wrapper).attributes('disabled')).toBeDefined();
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it('exporte avec Entrée depuis l\'emplacement', async () => {
      const { wrapper, onConfirm } = mountDialog();

      await wrapper.find('input.theatre-folder-input').trigger('keydown', { key: 'Enter' });

      expect(onConfirm).toHaveBeenCalledOnce();
    });

    it('n\'exporte pas sans dossier', async () => {
      const { wrapper, onConfirm } = mountDialog();

      await folderInput(wrapper).setValue('');
      await exportButton(wrapper).trigger('click');
      await filenameInput(wrapper).trigger('keydown', { key: 'Enter' });

      expect(onConfirm).not.toHaveBeenCalled();
    });

    it('transmet les réglages retouchés à la main', async () => {
      const { wrapper, onConfirm } = mountDialog();

      await control(wrapper, 'Format').setValue('A5');
      await quad(wrapper, 'Marges (mm)', 'gauche').setValue('20');
      await control(wrapper, 'Police').setValue('sans');
      await control(wrapper, 'Interligne').setValue('1.2');
      await checkbox(wrapper, 'Titres en gras').setValue(false);
      await control(wrapper, 'Nom').setValue('inline');
      await quad(wrapper, 'Retrait du texte (mm)', 'droite').setValue('5');
      await control(wrapper, 'Didascalie d’ouverture').setValue('own-line');
      await checkbox(wrapper, 'Entre parenthèses').setValue(false);
      await control(wrapper, 'Numérotation').setValue('replies');
      await control(wrapper, 'Acte et scène en cours').setValue('footer');
      await checkbox(wrapper, 'Avec le titre de la pièce').setValue(true);
      await exportButton(wrapper).trigger('click');

      expect(lastOptions(onConfirm).layout).toEqual({
        ...DEFAULT_LAYOUT,
        pageSize: 'A5', marginLeft: 20, font: 'sans', lineHeight: 1.2, headingBold: false,
        namePosition: 'inline', dialogueRightIndent: 5, openingAside: 'own-line', stageParens: false,
        numbering: 'replies', runningHeads: 'footer', runningTitle: true,
      });
    });

    it('remplace les nombres vides ou négatifs par les valeurs du manuscrit, garde les autres', async () => {
      const { wrapper, onConfirm } = mountDialog({ initialLayout: preset('edition').options });

      await quad(wrapper, 'Marges (mm)', 'haut').setValue('');
      await quad(wrapper, 'Marges (mm)', 'droite').setValue('-5');
      await control(wrapper, 'Taille (pt)').setValue('11');
      await control(wrapper, 'Colonne de notes (mm)').setValue('0');
      await exportButton(wrapper).trigger('click');

      expect(lastOptions(onConfirm).layout).toEqual({
        ...preset('edition').options,
        marginTop: DEFAULT_LAYOUT.marginTop,
        marginRight: DEFAULT_LAYOUT.marginRight,
        fontSize: 11,
        notesColumn: 0,
      });
    });

    it('reprend la typographie française reçue et la transmet décochée', async () => {
      const { wrapper, onConfirm } = mountDialog({ initialTypography: false });

      const initially = checked(wrapper, 'Typographie française');
      await checkbox(wrapper, 'Typographie française').setValue(true);
      await exportButton(wrapper).trigger('click');
      await checkbox(wrapper, 'Typographie française').setValue(false);
      await exportButton(wrapper).trigger('click');

      expect(initially).toBe(false);
      expect(onConfirm.mock.calls.map(c => c[1].frenchTypography)).toEqual([true, false]);
    });

    it('transmet la case des personnages présents cochée à la main', async () => {
      const { wrapper, onConfirm } = mountDialog();

      await checkbox(wrapper, 'Personnages présents au début de chaque scène').setValue(true);
      await exportButton(wrapper).trigger('click');

      expect(lastOptions(onConfirm).includeSceneCast).toBe(true);
    });
  });

  describe('format', () => {
    it('propose le format de la commande et laisse en choisir un autre : titre, extension et export suivent', async () => {
      const { wrapper, onConfirm } = mountDialog({ format: 'pdf', initialRole: 'HAMLET', roles: ['HAMLET'] });
      const formats = wrapper.findAll('.theatre-export-format .theatre-choice');
      expect(formats.map(b => [b.text(), b.classes('is-selected')])).toEqual([['PDF', true], ['ODT', false], ['EPUB', false]]);

      await formats[1].trigger('click');
      await exportButton(wrapper).trigger('click');

      expect(wrapper.find('h3').text()).toBe('Exporter en ODT');
      expect(wrapper.find('.theatre-ext-label').text()).toBe('.odt');
      expect(onConfirm.mock.calls[0][2]).toBe('odt');
      expect(lastOptions(onConfirm).role).toBe('HAMLET');
    });
  });

  describe('liste des personnages', () => {
    it('reprend le choix du dernier export : sans liste, ou par nombre de répliques', () => {
      expect(checked(mountDialog({ initialCharacterList: false }).wrapper, 'Inclure la liste des personnages après le titre')).toBe(false);
      const { wrapper } = mountDialog({ initialOrder: 'lines' });
      expect(wrapper.findAll('.theatre-option-sub input').map(i => (i.element as HTMLInputElement).checked)).toEqual([false, false, true]);
    });

    it('sans distribution, l’ordre de la distribution retenu devient l’ordre d’apparition', () => {
      const { wrapper } = mountDialog({ hasCast: false, initialCharacterList: true, initialOrder: 'cast' });
      expect(wrapper.findAll('.theatre-option-sub input').map(i => (i.element as HTMLInputElement).checked)).toEqual([true, false]);
    });

    it('avec une distribution : liste incluse, triée selon la distribution, trois ordres proposés', () => {
      const { wrapper } = mountDialog({ hasCast: true });

      expect(checked(wrapper, 'Inclure la liste des personnages après le titre')).toBe(true);
      const radios = wrapper.findAll('.theatre-option-sub label');
      expect(radios.map(r => r.text())).toEqual([
        'Ordre de la distribution (avec les descriptions)',
        'Ordre d’apparition',
        'Par nombre de répliques (décroissant)',
      ]);
      expect(radios.map(r => (r.find('input').element as HTMLInputElement).checked)).toEqual([true, false, false]);
      expect(hidden(wrapper.find('.theatre-option-sub'))).toBe(false);
    });

    it('sans distribution : liste exclue, ordre d\'apparition, pas d\'ordre de la distribution', async () => {
      const { wrapper, onConfirm } = mountDialog({ hasCast: false });

      await exportButton(wrapper).trigger('click');

      expect(checked(wrapper, 'Inclure la liste des personnages après le titre')).toBe(false);
      expect(hidden(wrapper.find('.theatre-option-sub'))).toBe(true);
      expect(wrapper.text()).not.toContain('Ordre de la distribution');
      expect(lastOptions(onConfirm)).toMatchObject({ includeCharacterList: false, characterListOrder: 'appearance' });
    });

    it('inclure la liste fait apparaître le choix de l\'ordre', async () => {
      const { wrapper, onConfirm } = mountDialog({ hasCast: false });

      await checkbox(wrapper, 'Inclure la liste des personnages après le titre').setValue(true);
      await exportButton(wrapper).trigger('click');

      expect(hidden(wrapper.find('.theatre-option-sub'))).toBe(false);
      expect(lastOptions(onConfirm)).toMatchObject({ includeCharacterList: true, characterListOrder: 'appearance' });
    });

    it('transmet l\'ordre choisi : « Par nombre de répliques » donne lines', async () => {
      const { wrapper, onConfirm } = mountDialog();

      await option(wrapper, 'Par nombre de répliques').find('input').setValue(true);
      await exportButton(wrapper).trigger('click');

      expect(lastOptions(onConfirm).characterListOrder).toBe('lines');
    });
  });

  describe('repères selon le format', () => {
    it('en ODT, signale que la colonne de notes n\'a qu\'un filet (Cahier de régie)', async () => {
      const { wrapper } = mountDialog({ format: 'odt' });

      await card(wrapper, 'Cahier de régie').trigger('click');

      expect(hints(wrapper)).toContain('En ODT, un filet sépare la colonne, sans lignes.');
    });

    it('en ODT sans colonne de notes, ne dit rien du filet', () => {
      const { wrapper } = mountDialog({ format: 'odt' });

      expect(hints(wrapper)).not.toContain('En ODT, un filet sépare la colonne, sans lignes.');
    });

    it('en ODT, signale que le numéro acte-scène-page devient le numéro seul (Format anglo-saxon)', async () => {
      const { wrapper } = mountDialog({ format: 'odt' });

      await card(wrapper, 'Format anglo-saxon').trigger('click');

      expect(hints(wrapper)).toContain('L’ODT affiche le numéro de page seul.');
    });

    it('en PDF, n\'affiche aucune de ces deux remarques', async () => {
      const { wrapper } = mountDialog({ format: 'pdf' });

      await card(wrapper, 'Cahier de régie').trigger('click');
      await control(wrapper, 'Forme').setValue('act-scene-page');

      expect(hints(wrapper)).not.toContain('En ODT, un filet sépare la colonne, sans lignes.');
      expect(hints(wrapper)).not.toContain('L’ODT affiche le numéro de page seul.');
    });

    it('cache « Avec le titre de la pièce » quand l\'acte et la scène ne sont affichés nulle part', async () => {
      const { wrapper } = mountDialog();

      const before = hidden(option(wrapper, 'Avec le titre de la pièce'));
      await control(wrapper, 'Acte et scène en cours').setValue('none');

      expect(before).toBe(false);
      expect(hidden(option(wrapper, 'Avec le titre de la pièce'))).toBe(true);
    });

    it('cache la forme du numéro de page quand il n\'y a pas de numéro', async () => {
      const { wrapper } = mountDialog();

      const before = hidden(field(wrapper, 'Forme'));
      await control(wrapper, 'Numéro de page').setValue('none');

      expect(before).toBe(false);
      expect(hidden(field(wrapper, 'Forme'))).toBe(true);
    });

    it('en EPUB, retire ce que règle la liseuse et ce qui suppose une page fixe, et le dit', () => {
      const { wrapper } = mountDialog({ format: 'epub' });
      const labels = wrapper.findAll('.theatre-layout-field > span:first-child').map(s => s.text());

      for (const gone of ['Format', 'Marges (mm)', 'Taille (pt)', 'Colonne de notes (mm)', 'Acte et scène en cours', 'Numéro de page', 'Forme']) {
        expect(labels).not.toContain(gone);
      }
      expect(labels).toEqual(expect.arrayContaining(['Police', 'Interligne', 'Alinéa (mm)', 'Numérotation']));
      expect(hints(wrapper)).toEqual(expect.arrayContaining([
        'En EPUB, la liseuse règle la page, les marges et la taille du texte.',
        'En EPUB, le texte suit l’écran : ni colonne de notes, ni en-tête, ni numéro de page.',
      ]));
    });

    it('en EPUB, l’aperçu n’a ni en-tête, ni pied, ni colonne de notes', async () => {
      const { wrapper } = mountDialog({ format: 'epub' });

      await card(wrapper, 'Cahier de régie').trigger('click');

      expect(wrapper.find('.theatre-layout-big .page-head').exists()).toBe(false);
      expect(wrapper.find('.theatre-layout-big .page-foot').exists()).toBe(false);
      expect(wrapper.find('.theatre-layout-big .page-notes').exists()).toBe(false);
    });

    it('passer de l’EPUB au PDF rend les réglages de la page', async () => {
      const { wrapper, onConfirm } = mountDialog({ format: 'epub' });

      await wrapper.findAll('.theatre-export-format .theatre-choice')[0].trigger('click');
      await exportButton(wrapper).trigger('click');

      expect(field(wrapper, 'Marges (mm)')).toBeDefined();
      expect(field(wrapper, 'Numéro de page')).toBeDefined();
      expect(onConfirm.mock.calls[0][2]).toBe('pdf');
    });
  });

  it('range les réglages fins dans un volet « Personnaliser la mise en page » replié', () => {
    const { wrapper } = mountDialog();

    const details = wrapper.find('details.theatre-layout-custom');
    expect(details.find('summary').text()).toBe('Personnaliser la mise en page');
    expect((details.element as HTMLDetailsElement).open).toBe(false);
    expect(details.findAll('legend').map(l => l.text())).toEqual(['Page', 'Actes et scènes', 'Répliques', 'Didascalies', 'Repères']);
  });

  it('montre la mise en page en cours dans le grand aperçu', async () => {
    const { wrapper } = mountDialog();

    const before = wrapper.find('.theatre-layout-big .page-notes').exists();
    await control(wrapper, 'Colonne de notes (mm)').setValue('40');

    expect(before).toBe(false);
    expect(wrapper.find('.theatre-layout-big .page-notes').exists()).toBe(true);
  });
});

describe('ExportDialog : texte d’un rôle', () => {
  const roleSelect = (w: VueWrapper) => w.find('.theatre-role-choice select');

  it('sans personnage connu, ne propose pas de rôle', () => {
    const { wrapper } = mountDialog();
    expect(roleSelect(wrapper).exists()).toBe(false);
  });

  it('choisir un rôle : la liste des personnages s’efface, le nom du fichier suit, le rôle part avec les options', async () => {
    const { wrapper, onConfirm } = mountDialog({ roles: ['HAMLET', 'OPHÉLIE'] });

    expect(roleSelect(wrapper).findAll('option').map(o => o.text())).toEqual([
      'toute la pièce', 'le rôle : HAMLET', 'le rôle : OPHÉLIE',
    ]);
    await roleSelect(wrapper).setValue('OPHÉLIE');

    expect(wrapper.text()).not.toContain('Inclure la liste des personnages');
    expect(wrapper.find('.theatre-option-hint').text()).toContain('précédée de la fin de la réplique qui l’appelle');
    expect((filenameInput(wrapper).element as HTMLInputElement).value).toBe('Hamlet - OPHÉLIE');

    await exportButton(wrapper).trigger('click');
    expect(onConfirm.mock.calls[0][0]).toBe('/home/moi/Exports/Hamlet - OPHÉLIE');
    expect(onConfirm.mock.calls[0][1].role).toBe('OPHÉLIE');
  });

  it('un rôle choisi d’avance (commande « texte d’un rôle ») ; un nom de fichier retouché n’est plus changé', async () => {
    const { wrapper } = mountDialog({ roles: ['HAMLET', 'OPHÉLIE'], initialRole: 'HAMLET' });

    expect((roleSelect(wrapper).element as HTMLSelectElement).value).toBe('HAMLET');
    expect((filenameInput(wrapper).element as HTMLInputElement).value).toBe('Hamlet - HAMLET');

    await filenameInput(wrapper).setValue('Pour Paul');
    await roleSelect(wrapper).setValue('OPHÉLIE');
    expect((filenameInput(wrapper).element as HTMLInputElement).value).toBe('Pour Paul');
  });
});
