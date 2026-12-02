<script setup lang="ts">
import type { ExportFormat } from '../../exporters';
import { useLayoutDraft } from '../../composables/layout-draft';
import LayoutPreview from '../LayoutPreview.vue';
import PageFieldset from './PageFieldset.vue';
import HeadingsFieldset from './HeadingsFieldset.vue';
import RepliesFieldset from './RepliesFieldset.vue';
import StageFieldset from './StageFieldset.vue';
import MarkersFieldset from './MarkersFieldset.vue';

defineProps<{
  format:      ExportFormat;
  sceneCast:   boolean;
  /** Nom du modèle reconnu, sinon « Personnalisée ». */
  presetLabel: string;
}>();

const { layout } = useLayoutDraft();
</script>

<template>
  <details class="theatre-layout-custom">
    <summary>Personnaliser la mise en page</summary>
    <div class="theatre-layout-editor">
      <div class="theatre-layout-form">
        <PageFieldset />
        <HeadingsFieldset />
        <RepliesFieldset />
        <StageFieldset />
        <MarkersFieldset :format="format" />
      </div>

      <div class="theatre-layout-big">
        <LayoutPreview :options="layout" :scene-cast="sceneCast" :width="300" />
        <p class="theatre-layout-hint">{{ presetLabel }}</p>
      </div>
    </div>
  </details>
</template>
