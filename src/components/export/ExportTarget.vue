<script setup lang="ts">
import { computed } from 'vue';
import type { ExportFormat } from '../../exporters';
import { useAutofocus } from '../../composables/useAutofocus';

export interface BrowseResult { dir: string; filename?: string }

const { format, browse } = defineProps<{
  format: ExportFormat;
  /** Dialogue « Enregistrer sous » de la coquille ; null si l'utilisateur annule. */
  browse: (dir: string, name: string) => Promise<BrowseResult | null>;
}>();
const filename = defineModel<string>('filename', { required: true });
const dir      = defineModel<string>('dir', { required: true });
const emit     = defineEmits<{ submit: []; cancel: [] }>();

const nodePath      = require('path') as typeof import('path');
const filenameInput = useAutofocus('filenameInput', { select: true });

const fullPath = computed(() => {
  const name = filename.value.trim();
  return name ? nodePath.join(dir.value.trim(), `${name}.${format}`) : dir.value.trim();
});

function onFilenameKeydown(e: KeyboardEvent): void {
  if (e.key === 'Enter')  emit('submit');
  if (e.key === 'Escape') emit('cancel');
}

async function chooseLocation(): Promise<void> {
  const chosen = await browse(dir.value.trim(), filename.value.trim());
  if (!chosen) return;
  dir.value = chosen.dir;
  if (chosen.filename !== undefined) filename.value = chosen.filename;
}

defineExpose({ focus: () => filenameInput.value?.focus() });
</script>

<template>
  <p class="theatre-modal-label">Nom du fichier :</p>
  <div class="theatre-input-row">
    <input
      ref="filenameInput"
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
      v-model="dir"
    />
    <button class="theatre-browse-btn" @click="chooseLocation">Parcourir…</button>
  </div>

  <p class="theatre-path-preview">{{ fullPath }}</p>
</template>
