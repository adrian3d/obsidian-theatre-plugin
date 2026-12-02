<script setup lang="ts">
import type { StatsData } from '../stats';
import { count, plural } from '../plural';

defineProps<{ data: StatsData | null }>();
const emit = defineEmits<{ refresh: [] }>();

function goalWidth(today: number, goal: number): string {
  return `${Math.min(100, Math.max(0, Math.round((today / goal) * 100)))}%`;
}
</script>

<template>
  <div class="theatre-toolbar">
    <span class="theatre-toolbar-title">{{ data?.sourceLabel ?? 'Statistiques' }}</span>
    <button class="theatre-toolbar-btn" @click="emit('refresh')">↻ Actualiser</button>
  </div>
  <h4>Répliques par personnage</h4>

  <template v-if="data">
    <p v-if="data.message" class="theatre-no-data">{{ data.message }}</p>

    <template v-else>
      <table class="theatre-stats-table">
        <thead>
          <tr>
            <th>Personnage</th>
            <th class="theatre-stat-num">#</th>
            <th class="theatre-stat-num">%</th>
            <th class="theatre-stat-bar-col"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in data.rows" :key="row.name" :title="`${plural(row.words, 'mot')} · ≈ ${row.duration}`">
            <td class="theatre-stat-name">{{ row.name }}</td>
            <td class="theatre-stat-num theatre-stat-count">{{ row.count }}</td>
            <td class="theatre-stat-num theatre-stat-pct">{{ row.pct }}%</td>
            <td class="theatre-stat-bar-cell">
              <div class="theatre-bar-bg">
                <div class="theatre-bar-fill" :style="{ width: row.width + '%' }"></div>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <p class="theatre-total">
        Total : {{ plural(data.replies, 'réplique') }} · {{ plural(data.words, 'mot') }} · ≈ {{ data.duration }}
      </p>

      <template v-if="data.groups?.length">
        <h4 class="theatre-writing-title">Temps de parole par groupe</h4>
        <table class="theatre-stats-table theatre-stats-groups">
          <tbody>
            <tr
              v-for="row in data.groups"
              :key="row.group ?? ''"
              :class="{ 'is-colored': row.hue !== null }"
              :style="row.hue !== null ? { '--theatre-hue': String(row.hue) } : {}"
              :title="`${plural(row.words, 'mot')} · ≈ ${row.duration}`"
            >
              <td class="theatre-stat-name" :class="{ 'theatre-colored': row.hue !== null, 'theatre-stat-loose': row.group === null }">
                {{ row.group ?? 'Sans groupe' }}
              </td>
              <td class="theatre-stat-num theatre-stat-pct">{{ row.pct }}%</td>
              <td class="theatre-stat-bar-cell">
                <div class="theatre-bar-bg">
                  <div class="theatre-bar-fill" :style="{ width: row.width + '%' }"></div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </template>
    </template>

    <template v-if="data.writing">
      <h4 class="theatre-writing-title">Écriture</h4>
      <p class="theatre-total">
        Aujourd’hui : {{ plural(data.writing.today, 'mot') }}<template v-if="data.writing.goal"> sur {{ count(data.writing.goal) }}</template>
        <template v-if="data.writing.goal && data.writing.today >= data.writing.goal"> ✓</template>
      </p>
      <div v-if="data.writing.goal" class="theatre-bar-bg theatre-goal-bar">
        <div class="theatre-bar-fill" :style="{ width: goalWidth(data.writing.today, data.writing.goal) }"></div>
      </div>
      <div class="theatre-week">
        <div v-for="d in data.writing.days" :key="d.day" class="theatre-week-day" :title="`${d.day} : ${plural(d.words, 'mot')}`">
          <div class="theatre-week-track">
            <div
              class="theatre-week-bar"
              :class="{ 'theatre-week-reached': data.writing.goal > 0 && d.words >= data.writing.goal }"
              :style="{ height: d.height + '%' }"
            ></div>
          </div>
          <span>{{ d.label }}</span>
        </div>
      </div>
    </template>
  </template>
</template>
