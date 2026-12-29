<script setup lang="ts">
import { onMounted, shallowRef, useTemplateRef, watch } from 'vue';

const { render, revision = 0, withoutNotes = false } = defineProps<{
  title:     string;
  /** Écrit la pièce dans l'élément donné (rendu Markdown d'Obsidian). */
  render:    (el: HTMLElement) => Promise<void>;
  /** Changé par la coquille quand la pièce est modifiée. */
  revision?: number;
  /** Masque les commentaires, les notes et les repères de rapport dans l'aperçu. */
  withoutNotes?: boolean;
}>();
const emit = defineEmits<{ togglePreview: [] }>();

const body    = useTemplateRef<HTMLElement>('body');
const busy    = shallowRef(false);
let   pending = false;

// Un rendu demandé pendant un autre est regroupé en un seul rendu à la suite.
async function refresh(): Promise<void> {
  if (!body.value) return;
  if (busy.value) { pending = true; return; }
  busy.value = true;
  try {
    await render(body.value);
  } catch (e) {
    console.error('[Théâtre Writer] Relecture impossible :', e);
  } finally {
    busy.value = false;
  }
  if (pending) { pending = false; await refresh(); }
}

onMounted(refresh);
watch(() => revision, refresh);
watch(() => withoutNotes, refresh);
</script>

<template>
  <div class="theatre-reader">
    <div class="theatre-toolbar">
      <span class="theatre-toolbar-title">{{ title }}</span>
      <div class="theatre-toolbar-actions">
        <button
          type="button"
          class="theatre-toolbar-btn theatre-reader-preview"
          :class="{ 'is-selected': withoutNotes }"
          :aria-pressed="withoutNotes"
          title="Masquer les notes, les rapports et les autres encadrés"
          @click="emit('togglePreview')"
        >{{ withoutNotes ? 'Afficher les notes' : 'Aperçu sans notes' }}</button>
        <button type="button" class="theatre-toolbar-btn theatre-reader-refresh" :disabled="busy" @click="refresh">↻ Actualiser</button>
      </div>
    </div>
    <div ref="body" class="theatre-reader-body markdown-rendered"></div>
  </div>
</template>
