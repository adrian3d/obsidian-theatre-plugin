<script setup lang="ts">
import type { VersionDiffData } from '../version-query';
import { count, plural } from '../plural';

defineProps<{ data: VersionDiffData | null }>();
const emit = defineEmits<{ refresh: []; openVersion: [] }>();

const SIGN = { same: ' ', add: '+', del: '−' } as const;
</script>

<template>
  <div class="theatre-diff">
    <div class="theatre-toolbar">
      <span class="theatre-toolbar-title">
        « {{ data?.label }} »<template v-if="data?.date"> — {{ data.date }}</template> → maintenant
      </span>
      <span class="theatre-toolbar-actions">
        <button class="theatre-toolbar-btn" @click="emit('openVersion')">Ouvrir la version</button>
        <button class="theatre-toolbar-btn" @click="emit('refresh')">↻ Actualiser</button>
      </span>
    </div>

    <p v-if="data?.message" class="theatre-no-data">{{ data.message }}</p>

    <template v-else-if="data">
      <p class="theatre-diff-summary">
        <span class="theatre-diff-added">+{{ count(data.added) }}</span> {{ data.added > 1 ? 'lignes ajoutées' : 'ligne ajoutée' }},
        <span class="theatre-diff-removed">−{{ count(data.removed) }}</span> {{ data.removed > 1 ? 'supprimées' : 'supprimée' }}
      </p>
      <p v-if="data.added + data.removed === 0" class="theatre-no-data">Aucune différence avec cette version.</p>

      <div class="theatre-diff-body">
        <template v-for="(block, i) in data.blocks" :key="i">
          <div v-if="block.kind === 'skip'" class="theatre-diff-skip">… {{ plural(block.count, 'ligne identique', 'lignes identiques') }} …</div>
          <template v-else>
            <div
              v-for="(line, j) in block.lines"
              :key="`${i}-${j}`"
              class="theatre-diff-line"
              :class="`theatre-diff-${line.type}`"
            >
              <span class="theatre-diff-no">{{ line.oldNo ?? '' }}</span>
              <span class="theatre-diff-no">{{ line.newNo ?? '' }}</span>
              <span class="theatre-diff-sign">{{ SIGN[line.type] }}</span>
              <span class="theatre-diff-text">{{ line.text }}</span>
            </div>
          </template>
        </template>
      </div>
    </template>
  </div>
</template>
