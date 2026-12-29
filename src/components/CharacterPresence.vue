<script setup lang="ts">
import { computed } from 'vue';
import type { CharacterPresence, CharacterSummary } from '../character-presence';
import type { RapportStep } from '../relations';
import { nameKey } from '../cast';
import { count, plural } from '../plural';

const { summary, message, links = [], timeline = [], issues = [] } = defineProps<{
  summary:   CharacterSummary | null;
  message:   string | null;
  links?:    CharacterPresence['links'];
  timeline?: CharacterPresence['timeline'];
  issues?:   CharacterPresence['issues'];
}>();
const emit = defineEmits<{
  openScene:     [index: number];
  openCharacter: [name: string];
  openStep:      [file: string, line: number | null];
}>();

/** → : son rapport envers l'autre ; ← : celui de l'autre envers lui ; ↔ : mutuel. */
function arrow(step: RapportStep): string {
  if (step.mutual) return '↔';
  return summary && nameKey(step.from) === nameKey(summary.name) ? '→' : '←';
}

function stepTitle(step: RapportStep): string {
  const where  = step.sceneTitle + (step.note ? ` — ${step.note}` : '');
  const absent = step.absent?.length ? ` ⚠ ${step.absent.join(', ')} ne parle pas dans cette scène` : '';
  return where + absent;
}

const notice = computed(() => message ?? summary?.message ?? null);

const line = computed(() => summary && [
  plural(summary.replies, 'réplique'),
  plural(summary.words, 'mot'),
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
          <button
            type="button"
            class="theatre-action-button theatre-sheet-scene-button"
            :aria-label="`Ouvrir la scène ${scene.title}`"
          >
            <span class="theatre-sheet-scene-title">{{ scene.title }}</span>
            <span class="theatre-sheet-scene-count">{{ count(scene.replies) }} répl. · {{ plural(scene.words, 'mot') }}</span>
          </button>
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

      <p v-for="link in links" :key="link.kind" class="theatre-sheet-links">
        <span class="theatre-sheet-label">{{ link.label }}</span>
        <button
          v-for="name in link.names"
          :key="name"
          type="button"
          class="theatre-sheet-partner"
          @click="emit('openCharacter', name)"
        >{{ name }}</button>
      </p>

      <div v-if="timeline.length" class="theatre-sheet-timeline">
        <span class="theatre-sheet-label">Au fil de la pièce</span>
        <div v-for="line in timeline" :key="line.partner" class="theatre-sheet-rapport">
          <button type="button" class="theatre-sheet-rapport-partner" @click="emit('openCharacter', line.partner)">{{ line.partner }}</button>
          <button
            v-for="(step, i) in line.steps"
            :key="i"
            type="button"
            class="theatre-sheet-step"
            :class="{ 'theatre-sheet-step-warning': step.absent?.length }"
            :title="stepTitle(step)"
            @click="emit('openStep', step.file, step.line)"
          >{{ arrow(step) }} {{ step.nature }}</button>
        </div>
      </div>

      <div v-if="issues.length" class="theatre-sheet-issues">
        <span class="theatre-sheet-label">À vérifier</span>
        <ul>
          <li v-for="(issue, i) in issues" :key="i" class="theatre-issue" :class="`theatre-issue-${issue.severity}`">
            <span class="theatre-issue-severity">{{ issue.severity === 'error' ? 'Incohérent' : 'À vérifier' }}</span>
            <span class="theatre-issue-message">{{ issue.message }}</span>
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>
