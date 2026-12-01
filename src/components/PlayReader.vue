<script setup lang="ts">
import { ref, onMounted } from 'vue';

const props = defineProps<{
  title: string;
  render: (el: HTMLElement) => Promise<void>;
}>();

const body    = ref<HTMLElement | null>(null);
const busy    = ref(false);
let   pending = false;

async function refresh(): Promise<void> {
  if (!body.value) return;
  if (busy.value) { pending = true; return; }
  busy.value = true;
  try {
    await props.render(body.value);
  } finally {
    busy.value = false;
  }
  if (pending) { pending = false; await refresh(); }
}

onMounted(refresh);
defineExpose({ refresh });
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
