<script setup lang="ts">
import { ref, onMounted } from 'vue';
import type { StatsData } from '../stats';

const props = defineProps<{ load: () => Promise<StatsData> }>();

const data = ref<StatsData | null>(null);

let gen = 0; // annule les rendus obsolètes quand plusieurs rafraîchissements se chevauchent

async function refresh(): Promise<void> {
  const myGen = ++gen;
  const next  = await props.load();
  if (myGen === gen) data.value = next;
}

const fr = (n: number) => n.toLocaleString('fr-FR');

onMounted(refresh);
defineExpose({ refresh });
</script>

<template>
  <h4>🎭 Répliques par personnage</h4>

  <template v-if="data">
    <p v-if="data.sourceLabel" class="theatre-source-label">{{ data.sourceLabel }}</p>
    <p v-if="data.message" class="theatre-no-data">{{ data.message }}</p>

    <template v-else>
      <table class="theatre-stats-table">
        <thead>
          <tr>
            <th>Personnage</th>
            <th style="text-align:right">#</th>
            <th style="text-align:right">%</th>
            <th style="width:90px"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in data.rows" :key="row.name" :title="`${fr(row.words)} mots · ≈ ${row.duration}`">
            <td class="theatre-stat-name">{{ row.name }}</td>
            <td style="text-align:right;font-variant-numeric:tabular-nums">{{ row.count }}</td>
            <td style="text-align:right;color:var(--text-muted)">{{ row.pct }}%</td>
            <td style="padding-left:8px">
              <div class="theatre-bar-bg">
                <div class="theatre-bar-fill" :style="{ width: row.width + '%' }"></div>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <p class="theatre-total">
        Total : {{ fr(data.replies) }} réplique{{ data.replies > 1 ? 's' : '' }}
        · {{ fr(data.words) }} mots · ≈ {{ data.duration }}
      </p>
      <button class="theatre-refresh-btn" @click="refresh">↻ Actualiser</button>
    </template>
  </template>
</template>
