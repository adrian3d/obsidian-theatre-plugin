<script setup lang="ts">
import { onMounted, shallowRef, useTemplateRef, watch } from 'vue';

const { render, revision = 0 } = defineProps<{
  title:     string;
  /** Écrit la pièce dans l'élément donné (rendu Markdown d'Obsidian). */
  render:    (el: HTMLElement) => Promise<void>;
  /** Changé par la coquille quand la pièce est modifiée. */
  revision?: number;
}>();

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
</script>

<template>
  <div class="theatre-reader">
    <div class="theatre-reader-toolbar">
      <span class="theatre-reader-title">📖 {{ title }}</span>
      <button class="theatre-refresh-btn" :disabled="busy" @click="refresh">↻ Actualiser</button>
    </div>
    <div ref="body" class="theatre-reader-body markdown-rendered"></div>
  </div>
</template>
