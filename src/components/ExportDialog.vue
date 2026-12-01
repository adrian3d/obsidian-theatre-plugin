<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue';
import type { ExportOptions } from '../script';

const nodePath = require('path') as typeof import('path');

const props = defineProps<{
  format: 'odt' | 'pdf';
  initialFilename: string;
  initialDir: string;
  hasCast: boolean;
  initialTypography: boolean;
  onBrowse: (dir: string, name: string) => Promise<{ dir: string; filename?: string } | null>;
  onConfirm: (absolutePath: string, options: ExportOptions) => void;
  onCancel: () => void;
}>();

const filename             = ref(props.initialFilename);
const absDir               = ref(props.initialDir);
const includeCharacterList = ref(props.hasCast);
const characterListOrder   = ref<ExportOptions['characterListOrder']>(props.hasCast ? 'cast' : 'appearance');
const includeSceneCast     = ref(false);
const frenchTypography     = ref(props.initialTypography);

const filenameEl = ref<HTMLInputElement | null>(null);

const preview = computed(() => {
  const dir  = absDir.value.trim();
  const name = filename.value.trim();
  return name ? nodePath.join(dir, `${name}.${props.format}`) : dir;
});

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

  <p class="theatre-modal-label">Options :</p>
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
