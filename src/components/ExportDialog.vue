<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from 'vue';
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

const props = defineProps<{
  format:            ExportFormat;
  initialFilename:   string;
  initialDir:        string;
  hasCast:           boolean;
  initialTypography: boolean;
  initialLayout:     LayoutOptions;
  initialSaved:      SavedLayout[];
  /** Choix du dernier export ; null : celui du modèle. */
  initialSceneCast?: boolean | null;
  /** Personnages dont on peut exporter le texte du rôle. */
  roles?:            string[];
  initialRole?:      string | null;
  onBrowse:          (dir: string, name: string) => Promise<BrowseResult | null>;
}>();
const emit = defineEmits<{
  /** Chemin sans extension : l'exporteur ajoute celle du format. */
  confirm:     [absolutePath: string, options: ExportOptions];
  cancel:      [];
  saveLayouts: [saved: SavedLayout[]];
}>();

const nodePath = require('path') as typeof import('path');

const draft = provideLayoutDraft(props.initialLayout);
const { saved, presets, save, forget } = useSavedLayouts(props.initialSaved, list => emit('saveLayouts', list));
const sceneCast     = shallowRef(props.initialSceneCast ?? presetOf(props.initialLayout, presets.value)?.sceneCast ?? false);
const current       = computed(() => presetOf(draft.layout, presets.value, sceneCast.value));

const initialPreset = current.value;
const filename      = shallowRef(props.initialFilename);
const dir           = shallowRef(props.initialDir);
const characterList = shallowRef(props.hasCast);
const order         = shallowRef<ExportOptions['characterListOrder']>(props.hasCast ? 'cast' : 'appearance');
const typography    = shallowRef(props.initialTypography);
const layoutName    = shallowRef(initialPreset?.saved ? initialPreset.label : '');
const role          = shallowRef(props.initialRole ?? null);

const fileFor = (r: string | null) => (r ? `${props.initialFilename} - ${r}` : props.initialFilename);
if (role.value) filename.value = fileFor(role.value);
// Le nom proposé suit le rôle choisi, tant que l'auteur ne l'a pas changé.
watch(role, (next, previous) => {
  if (filename.value === fileFor(previous)) filename.value = fileFor(next);
});

const target = useTemplateRef<InstanceType<typeof ExportTarget>>('target');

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
  const name = filename.value.trim();
  const folder = dir.value.trim();
  if (!name || !folder) {
    target.value?.focus();
    return;
  }
  emit('confirm', nodePath.join(folder, name), {
    includeCharacterList: characterList.value,
    characterListOrder:   order.value,
    includeSceneCast:     sceneCast.value,
    frenchTypography:     typography.value,
    layout:               draft.cleaned(),
    role:                 role.value,
  });
}
</script>

<template>
  <h3>Exporter en {{ format.toUpperCase() }}</h3>

  <ExportTarget
    ref="target"
    v-model:filename="filename"
    v-model:dir="dir"
    :format="format"
    :browse="onBrowse"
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

  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn"  @click="emit('cancel')">Annuler</button>
    <button class="theatre-confirm-btn" @click="confirm">Exporter →</button>
  </div>
</template>
