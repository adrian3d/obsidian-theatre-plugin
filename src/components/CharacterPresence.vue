<script setup lang="ts">
import { computed } from 'vue';
import type { CharacterSummary } from '../character-presence';

const { summary, message } = defineProps<{ summary: CharacterSummary | null; message: string | null }>();
const emit = defineEmits<{ openScene: [index: number]; openCharacter: [name: string] }>();

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;
const fr     = (n: number) => n.toLocaleString('fr-FR');
const words  = (n: number) => `${fr(n)} mot${n > 1 ? 's' : ''}`;

const notice = computed(() => message ?? summary?.message ?? null);

const line = computed(() => summary && [
  plural(summary.replies, 'réplique'),
  words(summary.words),
  `≈ ${summary.duration}`,
  `${plural(summary.present, 'scène')} sur ${summary.sceneCount}`,
].join(' · '));

const span = computed(() => {
  if (!summary?.first) return null;
  return summary.first === summary.last ? `Dans ${summary.first}` : `De ${summary.first} à ${summary.last}`;
});
</script>

<template>
  <div class="theatre-sheet-presence">
    <p v-if="notice" class="theatre-no-data">{{ notice }}</p>

    <template v-else-if="summary">
      <p class="theatre-sheet-summary">{{ line }}</p>
      <p v-if="span" class="theatre-sheet-span">{{ span }}</p>

      <ul class="theatre-sheet-scenes">
        <li v-for="scene in summary.scenes" :key="scene.index" class="theatre-sheet-scene" @click="emit('openScene', scene.index)">
          <span class="theatre-sheet-scene-title">{{ scene.title }}</span>
          <span class="theatre-sheet-scene-count">{{ scene.replies }} répl. · {{ words(scene.words) }}</span>
        </li>
      </ul>

      <p v-if="summary.partners.length" class="theatre-sheet-partners">
        <span class="theatre-sheet-label">Partage la scène avec</span>
        <button
          v-for="partner in summary.partners"
          :key="partner.name"
          type="button"
          class="theatre-sheet-partner"
          @click="emit('openCharacter', partner.name)"
        >{{ partner.name }} ({{ plural(partner.scenes, 'scène') }})</button>
      </p>
    </template>
  </div>
</template>
