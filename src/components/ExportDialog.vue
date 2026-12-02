<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import type { ExportFormat } from '../exporters';
import type { ExportOptions } from '../script';
import { presetOf, type LayoutOptions, type LayoutPreset, type SavedLayout } from '../layout';
import { provideLayoutDraft } from '../composables/layout-draft';
import { useSavedLayouts } from '../composables/useSavedLayouts';
import ExportTarget, { type BrowseResult } from './export/ExportTarget.vue';
import LayoutPicker from './export/LayoutPicker.vue';
import SaveLayoutForm from './export/SaveLayoutForm.vue';
import LayoutEditor from './export/LayoutEditor.vue';
import ContentOptions from './export/ContentOptions.vue';
import ModalButtons from './ModalButtons.vue';

// Sans valeur par défaut, Vue changerait un booléen absent en false.
const props = withDefaults(defineProps<{
  /** Format proposé ; la fenêtre laisse en choisir un autre. */
  format:            ExportFormat;
  initialFilename:   string;
  initialDir:        string;
  hasCast:           boolean;
  initialTypography: boolean;
  initialLayout:     LayoutOptions;
  initialSaved:      SavedLayout[];
  /** Choix du dernier export ; null : celui du modèle. */
  initialSceneCast?: boolean | null;
  /** Choix du dernier export ; null : liste après le titre, dans l'ordre de la distribution s'il y en a une. */
  initialCharacterList?:  boolean | null;
  initialOrder?:          ExportOptions['characterListOrder'] | null;
  /** Personnages dont on peut exporter le texte du rôle. */
  roles?:            string[];
  initialRole?:      string | null;
  onBrowse:          (dir: string, name: string, format: ExportFormat) => Promise<BrowseResult | null>;
}>(), { initialSceneCast: null, initialCharacterList: null, initialOrder: null });
const emit = defineEmits<{
  /** Chemin sans extension : l'exporteur ajoute celle du format. */
  confirm:     [absolutePath: string, options: ExportOptions, format: ExportFormat];
  cancel:      [];
  saveLayouts: [saved: SavedLayout[]];
}>();

const nodePath = require('path') as typeof import('path');
const FORMATS: ExportFormat[] = ['pdf', 'odt', 'epub'];

const draft = provideLayoutDraft(props.initialLayout);
const { saved, presets, save, forget } = useSavedLayouts(props.initialSaved, list => emit('saveLayouts', list));
const sceneCast     = shallowRef(props.initialSceneCast ?? presetOf(props.initialLayout, presets.value)?.sceneCast ?? false);
const current       = computed(() => presetOf(draft.layout, presets.value, sceneCast.value));

const initialPreset = current.value;
const format        = shallowRef(props.format);
const filename      = shallowRef(props.initialFilename);
const dir           = shallowRef(props.initialDir);
const characterList = shallowRef(props.initialCharacterList ?? props.hasCast);
const order         = shallowRef<ExportOptions['characterListOrder']>(
  props.initialOrder && (props.initialOrder !== 'cast' || props.hasCast) ? props.initialOrder : props.hasCast ? 'cast' : 'appearance');
const typography    = shallowRef(props.initialTypography);
const layoutName    = shallowRef(initialPreset?.saved ? initialPreset.label : '');
const role          = shallowRef(props.initialRole ?? null);

const fileFor = (r: string | null) => (r ? `${props.initialFilename} - ${r}` : props.initialFilename);
if (role.value) filename.value = fileFor(role.value);
// Le nom proposé suit le rôle choisi, tant que l'auteur ne l'a pas changé.
watch(role, (next, previous) => {
  if (filename.value === fileFor(previous)) filename.value = fileFor(next);
});

const valid = computed(() => filename.value.trim() !== '' && dir.value.trim() !== '');

function choose(preset: LayoutPreset): void {
  draft.apply(preset.options);
  sceneCast.value = preset.sceneCast;
  // Retoucher un modèle enregistré propose de le mettre à jour plutôt que d'en créer un autre.
  layoutName.value = preset.saved ? preset.label : '';
}

function saveLayout(name: string): void {
  const options = draft.cleaned();
  save({ name, sceneCast: sceneCast.value, options });
  // Le formulaire montre ce qui a été enregistré : un champ vidé reprend la valeur corrigée.
  draft.apply(options);
}

function confirm(): void {
  if (!valid.value) return;
  emit('confirm', nodePath.join(dir.value.trim(), filename.value.trim()), {
    includeCharacterList: characterList.value,
    characterListOrder:   order.value,
    includeSceneCast:     sceneCast.value,
    frenchTypography:     typography.value,
    layout:               draft.cleaned(),
    role:                 role.value,
  }, format.value);
}
</script>

<template>
  <h3>Exporter en {{ format.toUpperCase() }}</h3>

  <p class="theatre-modal-label">Format</p>
  <div class="theatre-choices theatre-export-format">
    <button
      v-for="f in FORMATS"
      :key="f"
      type="button"
      class="theatre-choice"
      :class="{ 'is-selected': format === f }"
      @click="format = f"
    >{{ f.toUpperCase() }}</button>
  </div>

  <ExportTarget
    v-model:filename="filename"
    v-model:dir="dir"
    :format="format"
    :browse="(d: string, n: string) => onBrowse(d, n, format)"
    @submit="confirm"
    @cancel="emit('cancel')"
  />

  <LayoutPicker
    :presets="presets"
    :current="current"
    @choose="choose"
    @forget="preset => forget(preset.label)"
  />
  <SaveLayoutForm v-if="!current" v-model:name="layoutName" :saved="saved" @save="saveLayout" />

  <LayoutEditor :format="format" :scene-cast="sceneCast" :preset-label="current ? current.label : 'Personnalisée'" />

  <ContentOptions
    v-model:character-list="characterList"
    v-model:order="order"
    v-model:scene-cast="sceneCast"
    v-model:typography="typography"
    v-model:role="role"
    :has-cast="hasCast"
    :roles="roles"
  />

  <ModalButtons label="Exporter" :disabled="!valid" @confirm="confirm" @cancel="emit('cancel')" />
</template>
