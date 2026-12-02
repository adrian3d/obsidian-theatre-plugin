<script setup lang="ts">
import type { LayoutPreset } from '../../layout';
import LayoutPreview from '../LayoutPreview.vue';

defineProps<{
  presets: LayoutPreset[];
  /** Modèle qui correspond aux réglages, s'il y en a un. */
  current: LayoutPreset | undefined;
}>();
const emit = defineEmits<{ choose: [preset: LayoutPreset]; forget: [preset: LayoutPreset] }>();
</script>

<template>
  <p class="theatre-modal-label">Mise en page :</p>
  <div class="theatre-layout-cards">
    <div v-for="p in presets" :key="p.id" class="theatre-layout-card-wrap">
      <button
        type="button"
        :class="['theatre-layout-card', { 'is-selected': current?.id === p.id }]"
        :aria-pressed="current?.id === p.id"
        @click="emit('choose', p)"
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
        @click="emit('forget', p)"
      >×</button>
    </div>
  </div>
  <p class="theatre-layout-desc">{{ current ? current.description : 'Mise en page personnalisée.' }}</p>
</template>
