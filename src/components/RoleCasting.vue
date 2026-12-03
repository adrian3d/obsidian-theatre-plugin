<script setup lang="ts">
import { computed, useId } from 'vue';
import type { CastingIssueKind } from '../casting';
import type { CastingData } from '../casting-query';
import { plural } from '../plural';
import CastingGrid from './CastingGrid.vue';

const { data } = defineProps<{ data: CastingData | null }>();
const emit = defineEmits<{
  refresh:    [];
  assign:     [role: string, actor: string];
  selectPage: [path: string];
  copyPage:   [];
  openPage:   [];
  openScene:  [index: number];
}>();

const actorsList = useId();

const SEVERITY: Record<CastingIssueKind, string> = { together: 'Incohérent', 'quick-change': 'Changement rapide', mention: 'À vérifier' };

const knownActors = computed(() => [...new Set((data?.roles ?? []).flatMap(r => (r.actor ? [r.actor] : [])))].sort((a, b) => a.localeCompare(b, 'fr')));
const unassigned  = computed(() => (data?.roles ?? []).filter(r => !r.actor).map(r => r.name));

const counts = computed(() => {
  const issues = data?.issues ?? [];
  const errors = issues.filter(i => i.kind === 'together').length;
  const parts: string[] = [];
  if (errors) parts.push(plural(errors, 'incohérence'));
  if (issues.length - errors) parts.push(plural(issues.length - errors, 'point à vérifier', 'points à vérifier'));
  return parts.join(' · ');
});

function assign(role: string, event: Event): void {
  emit('assign', role, (event.target as HTMLInputElement).value);
}

function selectPage(event: Event): void {
  emit('selectPage', (event.target as HTMLSelectElement).value);
}
</script>

<template>
  <div class="theatre-casting theatre-coherence">
    <div class="theatre-toolbar">
      <span class="theatre-toolbar-title">{{ data?.title }}</span>
      <span class="theatre-toolbar-actions">
        <select v-if="data && data.pages.length > 1" class="dropdown theatre-casting-page" :value="data.page" @change="selectPage">
          <option v-for="page in data.pages" :key="page.path" :value="page.path">{{ page.name }}</option>
        </select>
        <template v-if="data?.page">
          <button class="theatre-toolbar-btn theatre-casting-open" @click="emit('openPage')">Ouvrir la page</button>
          <button class="theatre-toolbar-btn theatre-casting-copy" @click="emit('copyPage')">Nouvelle hypothèse</button>
        </template>
        <button class="theatre-toolbar-btn" @click="emit('refresh')">↻ Actualiser</button>
      </span>
    </div>

    <p v-if="data?.message" class="theatre-no-data">{{ data.message }}</p>

    <template v-else-if="data">
      <p v-if="!data.page" class="theatre-hint">
        Indiquez le comédien de chaque rôle : vos choix sont enregistrés dans la page « Répartition des rôles » du carnet.
      </p>

      <section class="theatre-coherence-section">
        <h4>Rôles</h4>
        <table class="theatre-stats-table theatre-casting-roles">
          <thead>
            <tr>
              <th>Personnage</th>
              <th>Comédien</th>
              <th class="theatre-stat-num">Répl.</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="role in data.roles" :key="role.name">
              <td
                class="theatre-stat-name"
                :class="{ 'theatre-colored': role.hue !== null }"
                :style="role.hue !== null ? { '--theatre-hue': String(role.hue) } : {}"
              >{{ role.name }}</td>
              <td>
                <input
                  type="text"
                  class="theatre-casting-actor"
                  :list="actorsList"
                  :value="role.actor ?? ''"
                  :aria-label="`Comédien de ${role.name}`"
                  @change="assign(role.name, $event)"
                  @keydown.enter="($event.target as HTMLInputElement).blur()"
                />
              </td>
              <td class="theatre-stat-num theatre-stat-count">{{ role.replies }}</td>
            </tr>
          </tbody>
        </table>
        <datalist :id="actorsList">
          <option v-for="actor in knownActors" :key="actor" :value="actor"></option>
        </datalist>
        <p v-if="data.unknown.length" class="theatre-hint theatre-casting-unknown">
          Absents de la pièce, mais encore dans la page : {{ data.unknown.join(', ') }}.
        </p>
      </section>

      <template v-if="data.actors.length">
        <section class="theatre-coherence-section theatre-casting-issues">
          <h4>Conflits</h4>
          <p v-if="!data.issues.length" class="theatre-no-data">✓ Aucun comédien n’est attendu deux fois en scène.</p>
          <template v-else>
            <p class="theatre-coherence-count">{{ counts }}</p>
            <ul>
              <li
                v-for="(issue, i) in data.issues"
                :key="i"
                class="theatre-issue"
                :class="{ 'theatre-issue-error': issue.kind === 'together' }"
              >
                <span class="theatre-issue-severity">{{ SEVERITY[issue.kind] }}</span>
                <span class="theatre-issue-message">{{ issue.message }}</span>
                <span class="theatre-issue-actions">
                  <button type="button" class="theatre-issue-go" @click="emit('openScene', issue.scene)">{{ data.scenes[issue.scene].title }}</button>
                </span>
              </li>
            </ul>
          </template>
        </section>

        <section class="theatre-coherence-section">
          <h4>Comédiens</h4>
          <table class="theatre-stats-table theatre-casting-actors">
            <thead>
              <tr>
                <th>Comédien</th>
                <th>Rôles</th>
                <th class="theatre-stat-num">Répl.</th>
                <th class="theatre-stat-num">Scènes</th>
                <th class="theatre-stat-num">%</th>
                <th class="theatre-stat-bar-col"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="actor in data.actors" :key="actor.name" :title="`${plural(actor.words, 'mot')} · ≈ ${actor.duration}`">
                <td class="theatre-stat-name">{{ actor.name }}</td>
                <td class="theatre-casting-actor-roles">{{ actor.roles.join(', ') }}</td>
                <td class="theatre-stat-num theatre-stat-count">{{ actor.replies }}</td>
                <td class="theatre-stat-num theatre-stat-count">{{ actor.scenes }}</td>
                <td class="theatre-stat-num theatre-stat-pct">{{ actor.pct }}%</td>
                <td class="theatre-stat-bar-cell">
                  <div class="theatre-bar-bg">
                    <div class="theatre-bar-fill" :style="{ width: actor.width + '%' }"></div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <p class="theatre-total">
            {{ plural(data.actors.length, 'comédien') }} pour {{ plural(data.roles.length - unassigned.length, 'rôle') }}<template
              v-if="unassigned.length"> · sans comédien : {{ unassigned.join(', ') }}</template>
          </p>
        </section>

        <section class="theatre-coherence-section">
          <h4>Présence en scène</h4>
          <CastingGrid :data="data" @open-scene="i => emit('openScene', i)" />
        </section>
      </template>
    </template>
  </div>
</template>
