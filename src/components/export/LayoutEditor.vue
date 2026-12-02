<script setup lang="ts">
import { computed } from 'vue';
import type { ExportFormat } from '../../exporters';
import { useLayoutDraft } from '../../composables/layout-draft';
import LayoutPreview from '../LayoutPreview.vue';
import PageFieldset from './PageFieldset.vue';
import HeadingsFieldset from './HeadingsFieldset.vue';
import RepliesFieldset from './RepliesFieldset.vue';
import StageFieldset from './StageFieldset.vue';
import MarkersFieldset from './MarkersFieldset.vue';

const { format } = defineProps<{
  format:      ExportFormat;
  sceneCast:   boolean;
  /** Nom du modèle reconnu, sinon « Personnalisée ». */
  presetLabel: string;
}>();

const { layout } = useLayoutDraft();
const preview = computed(() => format === 'epub'
  ? { ...layout, runningHeads: 'none' as const, pageNumber: 'none' as const, notesColumn: 0 }
  : layout);
</script>

<template>
  <details class="theatre-layout-custom">
    <summary>Personnaliser la mise en page</summary>
    <div class="theatre-layout-editor">
      <div class="theatre-layout-form">
        <PageFieldset :format="format" />
        <HeadingsFieldset />
        <RepliesFieldset />
        <StageFieldset />
        <MarkersFieldset :format="format" />
      </div>

      <div class="theatre-layout-big">
        <LayoutPreview :options="preview" :scene-cast="sceneCast" :width="300" />
        <p class="theatre-layout-hint">{{ presetLabel }}</p>
      </div>
    </div>
  </details>
</template>
