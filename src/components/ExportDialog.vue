<script setup lang="ts">
import { ref, reactive, computed, onMounted, nextTick } from 'vue';
import type { ExportOptions } from '../script';
import {
  DEFAULT_LAYOUT, LAYOUT_PRESETS, presetOf, savedPresets, saveLayout, removeLayout, isBuiltinName, hasSavedName,
  type LayoutOptions, type LayoutPreset, type SavedLayout,
} from '../layout';
import LayoutPreview from './LayoutPreview.vue';

const nodePath = require('path') as typeof import('path');

const props = defineProps<{
  format: 'odt' | 'pdf';
  initialFilename: string;
  initialDir: string;
  hasCast: boolean;
  initialTypography: boolean;
  initialLayout: LayoutOptions;
  initialSaved: SavedLayout[];
  onSaveLayouts: (saved: SavedLayout[]) => void;
  onBrowse: (dir: string, name: string) => Promise<{ dir: string; filename?: string } | null>;
  onConfirm: (absolutePath: string, options: ExportOptions) => void;
  onCancel: () => void;
}>();

const filename             = ref(props.initialFilename);
const absDir               = ref(props.initialDir);
const includeCharacterList = ref(props.hasCast);
const characterListOrder   = ref<ExportOptions['characterListOrder']>(props.hasCast ? 'cast' : 'appearance');
const saved                = ref<SavedLayout[]>([...props.initialSaved]);
const presets              = computed(() => [...LAYOUT_PRESETS, ...savedPresets(saved.value)]);
const initialPreset        = presetOf(props.initialLayout, presets.value);
const includeSceneCast     = ref(initialPreset?.sceneCast ?? false);
const frenchTypography     = ref(props.initialTypography);
const layout               = reactive<LayoutOptions>({ ...props.initialLayout });
const newName              = ref(initialPreset?.saved ? initialPreset.label : '');

const filenameEl = ref<HTMLInputElement | null>(null);

const preview = computed(() => {
  const dir  = absDir.value.trim();
  const name = filename.value.trim();
  return name ? nodePath.join(dir, `${name}.${props.format}`) : dir;
});

const current = computed(() => presetOf(layout, presets.value));

const nameError = computed(() => isBuiltinName(newName.value) ? 'Ce nom est celui d\'un modèle fourni.' : '');
const replacing = computed(() => hasSavedName(saved.value, newName.value));

function storeLayout(): void {
  const name = newName.value.trim();
  if (!name || nameError.value) return;
  saved.value = saveLayout(saved.value, { name, sceneCast: includeSceneCast.value, options: cleanLayout() });
  props.onSaveLayouts(saved.value);
}

function forget(p: LayoutPreset): void {
  saved.value = removeLayout(saved.value, p.label);
  props.onSaveLayouts(saved.value);
}

function choose(p: LayoutPreset): void {
  Object.assign(layout, p.options);
  includeSceneCast.value = p.sceneCast;
  // Retoucher un modèle enregistré propose de le mettre à jour plutôt que d'en créer un autre.
  newName.value = p.saved ? p.label : '';
}

/** Un champ numérique vidé revient à la valeur du manuscrit plutôt que de casser la mise en page. */
function cleanLayout(): LayoutOptions {
  const out = { ...layout } as Record<string, unknown>;
  for (const [k, v] of Object.entries(DEFAULT_LAYOUT)) {
    if (typeof v === 'number' && (typeof out[k] !== 'number' || !Number.isFinite(out[k]) || (out[k] as number) < 0)) out[k] = v;
  }
  return out as unknown as LayoutOptions;
}

async function browse(): Promise<void> {
  const chosen = await props.onBrowse(absDir.value.trim(), filename.value.trim());
  if (chosen) {
    absDir.value = chosen.dir;
    if (chosen.filename !== undefined) filename.value = chosen.filename;
  }
}

function go(): void {
  const name = filename.value.trim();
  const dir  = absDir.value.trim();
  if (!name || !dir) { filenameEl.value?.focus(); return; }
  props.onConfirm(nodePath.join(dir, name), {
    includeCharacterList: includeCharacterList.value,
    characterListOrder:   characterListOrder.value,
    includeSceneCast:     includeSceneCast.value,
    frenchTypography:     frenchTypography.value,
    layout:               cleanLayout(),
  });
}

function onFilenameKeydown(e: KeyboardEvent): void {
  if (e.key === 'Enter')  go();
  if (e.key === 'Escape') props.onCancel();
}

onMounted(async () => {
  await nextTick();
  setTimeout(() => { filenameEl.value?.focus(); filenameEl.value?.select(); }, 50);
});
</script>

<template>
  <h3>Exporter en {{ format.toUpperCase() }}</h3>

  <p class="theatre-modal-label">Nom du fichier :</p>
  <div class="theatre-input-row">
    <input
      ref="filenameEl"
      type="text"
      class="theatre-character-input theatre-filename-input"
      v-model="filename"
      @keydown="onFilenameKeydown"
    />
    <span class="theatre-ext-label">.{{ format }}</span>
  </div>

  <p class="theatre-modal-label">Emplacement :</p>
  <div class="theatre-input-row">
    <input
      type="text"
      class="theatre-character-input theatre-folder-input"
      v-model="absDir"
    />
    <button class="theatre-browse-btn" @click="browse">Parcourir…</button>
  </div>

  <p class="theatre-path-preview">{{ preview }}</p>

  <p class="theatre-modal-label">Mise en page :</p>
  <div class="theatre-layout-cards">
    <div v-for="p in presets" :key="p.id" class="theatre-layout-card-wrap">
      <button
        type="button"
        :class="['theatre-layout-card', { 'is-selected': current?.id === p.id }]"
        :aria-pressed="current?.id === p.id"
        @click="choose(p)"
      >
        <span class="theatre-layout-thumb"><LayoutPreview :options="p.options" :scene-cast="p.sceneCast" :width="112" /></span>
        <span class="theatre-layout-card-name">{{ p.label }}</span>
        <span class="theatre-layout-card-sub">{{ p.subtitle }}</span>
      </button>
      <button
        v-if="p.saved"
        type="button"
        class="theatre-layout-forget"
        :aria-label="`Supprimer le modèle ${p.label}`"
        :title="`Supprimer le modèle ${p.label}`"
        @click="forget(p)"
      >×</button>
    </div>
  </div>
  <p class="theatre-layout-desc">{{ current ? current.description : 'Mise en page personnalisée.' }}</p>
  <div v-if="!current" class="theatre-layout-save">
    <input
      type="text"
      placeholder="Nom du modèle"
      v-model="newName"
      @keydown.enter.prevent="storeLayout"
    />
    <button type="button" :disabled="!newName.trim() || !!nameError" @click="storeLayout">
      {{ replacing ? 'Remplacer le modèle' : 'Enregistrer comme modèle' }}
    </button>
  </div>
  <p v-if="!current && nameError" class="theatre-layout-hint">{{ nameError }}</p>

  <details class="theatre-layout-custom">
    <summary>Personnaliser la mise en page</summary>
    <div class="theatre-layout-editor">
      <div class="theatre-layout-form">
        <fieldset>
          <legend>Page</legend>
          <label class="theatre-layout-field"><span>Format</span>
            <select v-model="layout.pageSize">
              <option value="A4">A4</option>
              <option value="A5">A5 (livre)</option>
              <option value="Letter">Lettre US</option>
            </select>
          </label>
          <div class="theatre-layout-field"><span>Marges (mm)</span>
            <span class="theatre-layout-quad">
              <label>haut <input type="number" min="0" step="0.5" v-model.number="layout.marginTop" /></label>
              <label>bas <input type="number" min="0" step="0.5" v-model.number="layout.marginBottom" /></label>
              <label>gauche <input type="number" min="0" step="0.5" v-model.number="layout.marginLeft" /></label>
              <label>droite <input type="number" min="0" step="0.5" v-model.number="layout.marginRight" /></label>
            </span>
          </div>
          <label class="theatre-layout-field"><span>Police</span>
            <select v-model="layout.font">
              <option value="serif">À empattements (Times)</option>
              <option value="sans">Sans empattements (Arial)</option>
              <option value="mono">Machine à écrire (Courier)</option>
            </select>
          </label>
          <label class="theatre-layout-field"><span>Taille (pt)</span>
            <input type="number" min="6" max="24" step="0.5" v-model.number="layout.fontSize" />
          </label>
          <label class="theatre-layout-field"><span>Interligne</span>
            <input type="number" min="1" max="3" step="0.05" v-model.number="layout.lineHeight" />
          </label>
          <label class="theatre-option-label"><input type="checkbox" v-model="layout.justify" /> Texte justifié</label>
          <label class="theatre-layout-field"><span>Alinéa (mm)</span>
            <input type="number" min="0" step="1" v-model.number="layout.paragraphIndent" />
          </label>
        </fieldset>

        <fieldset>
          <legend>Actes et scènes</legend>
          <label class="theatre-layout-field"><span>Titres</span>
            <select v-model="layout.headingAlign">
              <option value="center">centrés</option>
              <option value="left">à gauche</option>
            </select>
          </label>
          <label class="theatre-option-label"><input type="checkbox" v-model="layout.headingCaps" /> Scènes en capitales</label>
          <label class="theatre-option-label"><input type="checkbox" v-model="layout.headingBold" /> Titres en gras</label>
          <label class="theatre-option-label"><input type="checkbox" v-model="layout.sceneNewPage" /> Chaque scène sur une nouvelle page</label>
        </fieldset>

        <fieldset>
          <legend>Répliques</legend>
          <label class="theatre-layout-field"><span>Nom</span>
            <select v-model="layout.namePosition">
              <option value="indented">au-dessus, en retrait</option>
              <option value="center">au-dessus, centré</option>
              <option value="left">au-dessus, à gauche</option>
              <option value="inline">en tête de la réplique</option>
            </select>
          </label>
          <label class="theatre-layout-field"><span>Nom en</span>
            <select v-model="layout.nameCase">
              <option value="caps">capitales</option>
              <option value="small-caps">petites capitales</option>
            </select>
          </label>
          <label class="theatre-option-label"><input type="checkbox" v-model="layout.nameBold" /> Nom en gras</label>
          <div class="theatre-layout-field"><span>Retrait du texte (mm)</span>
            <span class="theatre-layout-quad">
              <label>gauche <input type="number" min="0" step="1" v-model.number="layout.dialogueIndent" /></label>
              <label>droite <input type="number" min="0" step="1" v-model.number="layout.dialogueRightIndent" /></label>
            </span>
          </div>
          <label class="theatre-layout-field"><span>Didascalie d'ouverture</span>
            <select v-model="layout.openingAside">
              <option value="keep">dans la réplique</option>
              <option value="with-name">accolée au nom</option>
              <option value="own-line">sur sa ligne, sous le nom</option>
            </select>
          </label>
        </fieldset>

        <fieldset>
          <legend>Didascalies</legend>
          <label class="theatre-layout-field"><span>Alignement</span>
            <select v-model="layout.stageAlign">
              <option value="center">centrées</option>
              <option value="left">à gauche</option>
              <option value="justify">justifiées</option>
            </select>
          </label>
          <label class="theatre-layout-field"><span>Retrait (mm)</span>
            <input type="number" min="0" step="1" v-model.number="layout.stageIndent" />
          </label>
          <label class="theatre-option-label"><input type="checkbox" v-model="layout.stageParens" /> Entre parenthèses</label>
          <label class="theatre-option-label"><input type="checkbox" v-model="layout.stageSmall" /> Plus petites, en gris</label>
        </fieldset>

        <fieldset>
          <legend>Repères</legend>
          <label class="theatre-layout-field"><span>Numérotation</span>
            <select v-model="layout.numbering">
              <option value="none">aucune</option>
              <option value="verses">vers, tous les cinq</option>
              <option value="replies">répliques</option>
            </select>
          </label>
          <label class="theatre-layout-field"><span>Colonne de notes (mm)</span>
            <input type="number" min="0" step="1" v-model.number="layout.notesColumn" />
          </label>
          <p v-if="format === 'odt' && layout.notesColumn > 0" class="theatre-layout-hint">En ODT, un filet sépare la colonne, sans lignes.</p>
          <label class="theatre-layout-field"><span>Acte et scène en cours</span>
            <select v-model="layout.runningHeads">
              <option value="header">en-tête</option>
              <option value="footer">pied de page</option>
              <option value="none">nulle part</option>
            </select>
          </label>
          <label class="theatre-option-label" v-show="layout.runningHeads !== 'none'">
            <input type="checkbox" v-model="layout.runningTitle" /> Avec le titre de la pièce
          </label>
          <label class="theatre-layout-field"><span>Numéro de page</span>
            <select v-model="layout.pageNumber">
              <option value="bottom-center">en bas, centré</option>
              <option value="bottom-right">en bas, à droite</option>
              <option value="top-right">en haut, à droite</option>
              <option value="none">aucun</option>
            </select>
          </label>
          <label class="theatre-layout-field" v-show="layout.pageNumber !== 'none'"><span>Forme</span>
            <select v-model="layout.pageNumberStyle">
              <option value="page">numéro seul</option>
              <option value="act-scene-page">acte-scène-page (1-2-7.)</option>
            </select>
          </label>
          <p v-if="format === 'odt' && layout.pageNumberStyle === 'act-scene-page'" class="theatre-layout-hint">L'ODT affiche le numéro de page seul.</p>
        </fieldset>
      </div>

      <div class="theatre-layout-big">
        <LayoutPreview :options="layout" :scene-cast="includeSceneCast" :width="300" />
        <p class="theatre-layout-hint">{{ current ? current.label : 'Personnalisée' }}</p>
      </div>
    </div>
  </details>

  <p class="theatre-modal-label">Contenu :</p>
  <div class="theatre-options-section">
    <label class="theatre-option-label">
      <input type="checkbox" v-model="includeCharacterList" />
      Inclure la liste des personnages après le titre
    </label>

    <div class="theatre-option-sub" v-show="includeCharacterList">
      <label v-if="hasCast" class="theatre-option-label">
        <input type="radio" value="cast" v-model="characterListOrder" />
        Ordre de la distribution (avec les descriptions)
      </label>
      <label class="theatre-option-label">
        <input type="radio" value="appearance" v-model="characterListOrder" />
        Ordre d'apparition
      </label>
      <label class="theatre-option-label">
        <input type="radio" value="lines" v-model="characterListOrder" />
        Par nombre de répliques (décroissant)
      </label>
    </div>

    <label class="theatre-option-label">
      <input type="checkbox" v-model="includeSceneCast" />
      Personnages présents au début de chaque scène
    </label>

    <label class="theatre-option-label">
      <input type="checkbox" v-model="frenchTypography" />
      Typographie française (« », espaces insécables, …, apostrophes courbes)
    </label>
  </div>

  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn"  @click="onCancel">Annuler</button>
    <button class="theatre-confirm-btn" @click="go">Exporter →</button>
  </div>
</template>
