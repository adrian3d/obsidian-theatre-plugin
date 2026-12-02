<script setup lang="ts">
import { computed } from 'vue';
import type { Issue, IssueDomain } from '../coherence';
import type { CoherenceData } from '../coherence-query';

const { data } = defineProps<{ data: CoherenceData | null }>();
const emit = defineEmits<{
  refresh:       [];
  open:          [file: string, line: number | null];
  openCharacter: [name: string];
  fix:           [issue: Issue];
}>();

const DOMAINS: { id: IssueDomain; title: string }[] = [
  { id: 'kinship',   title: 'Parenté' },
  { id: 'relations', title: 'Liens et rapports' },
  { id: 'presence',  title: 'Présence en scène' },
];

const sections = computed(() => DOMAINS
  .map(d => ({ ...d, issues: (data?.issues ?? []).filter(i => i.domain === d.id) }))
  .filter(d => d.issues.length));

const counts = computed(() => {
  const issues = data?.issues ?? [];
  const errors = issues.filter(i => i.severity === 'error').length;
  const parts: string[] = [];
  if (errors) parts.push(`${errors} incohérence${errors > 1 ? 's' : ''}`);
  if (issues.length - errors) parts.push(`${issues.length - errors} point${issues.length - errors > 1 ? 's' : ''} à vérifier`);
  return parts.join(' · ');
});
</script>

<template>
  <div class="theatre-coherence">
    <div class="theatre-reader-toolbar">
      <span class="theatre-reader-title">🧭 {{ data?.title }}</span>
      <button class="theatre-refresh-btn" @click="emit('refresh')">↻ Actualiser</button>
    </div>

    <p v-if="data?.message" class="theatre-no-data">{{ data.message }}</p>
    <p v-else-if="data && !data.issues.length" class="theatre-no-data">✓ Rien à signaler.</p>

    <template v-else-if="data">
      <p class="theatre-coherence-count">{{ counts }}</p>
      <section v-for="section in sections" :key="section.id" class="theatre-coherence-section">
        <h4>{{ section.title }}</h4>
        <ul>
          <li v-for="(issue, i) in section.issues" :key="i" class="theatre-issue" :class="`theatre-issue-${issue.severity}`">
            <span class="theatre-issue-severity">{{ issue.severity === 'error' ? 'Incohérent' : 'À vérifier' }}</span>
            <span class="theatre-issue-message">{{ issue.message }}</span>
            <span class="theatre-issue-actions">
              <button
                v-for="name in issue.characters"
                :key="name"
                type="button"
                class="theatre-sheet-partner"
                @click="emit('openCharacter', name)"
              >{{ name }}</button>
              <button v-if="issue.at && issue.at.line !== null" type="button" class="theatre-issue-go" @click="emit('open', issue.at.file, issue.at.line)">Voir le repère</button>
              <button v-if="issue.fix" type="button" class="mod-cta theatre-issue-fix" @click="emit('fix', issue)">Compléter la fiche de {{ issue.fix.from }}</button>
            </span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
