<script setup lang="ts">
import { ref, onMounted } from 'vue';
import type { VersionDiffData } from '../version-view';

const props = defineProps<{
  load: () => Promise<VersionDiffData>;
  onOpenVersion: () => void;
}>();

const data = ref<VersionDiffData | null>(null);

async function refresh(): Promise<void> {
  data.value = await props.load();
}

const SIGN = { same: ' ', add: '+', del: '−' } as const;

onMounted(refresh);
defineExpose({ refresh });
</script>

<template>
  <div class="theatre-diff">
    <div class="theatre-reader-toolbar">
      <span class="theatre-reader-title">
        🕰️ « {{ data?.label }} »<template v-if="data?.date"> — {{ data.date }}</template> → maintenant
      </span>
      <span>
        <button class="theatre-refresh-btn" @click="onOpenVersion">Ouvrir la version</button>
        <button class="theatre-refresh-btn" @click="refresh">↻ Actualiser</button>
      </span>
    </div>

    <p v-if="data?.message" class="theatre-no-data">{{ data.message }}</p>

    <template v-else-if="data">
      <p class="theatre-diff-summary">
        <span class="theatre-diff-added">+{{ data.added }}</span> ligne{{ data.added > 1 ? 's' : '' }} ajoutée{{ data.added > 1 ? 's' : '' }},
        <span class="theatre-diff-removed">−{{ data.removed }}</span> supprimée{{ data.removed > 1 ? 's' : '' }}
      </p>
      <p v-if="data.added + data.removed === 0" class="theatre-no-data">Aucune différence avec cette version.</p>

      <div class="theatre-diff-body">
        <template v-for="(block, i) in data.blocks" :key="i">
          <div v-if="block.kind === 'skip'" class="theatre-diff-skip">… {{ block.count }} ligne{{ block.count > 1 ? 's' : '' }} identique{{ block.count > 1 ? 's' : '' }} …</div>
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
