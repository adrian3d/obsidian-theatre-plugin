<script setup lang="ts">
import { ref, onMounted } from 'vue';
import type { App } from 'obsidian';
import { countCharacterLines } from '../parser';
import { tryAssembleFullPlay } from '../assembler';

const props = defineProps<{ app: App }>();

interface Row { name: string; count: number; pct: number; width: number; }

const message     = ref<string | null>(null);   // état vide / invitation
const sourceLabel = ref('');
const rows        = ref<Row[]>([]);
const total       = ref(0);

let gen = 0; // annule les rendus obsolètes (équivalent de l'ancien refreshGen)

async function refresh(): Promise<void> {
  const myGen = ++gen;
  rows.value = [];
  total.value = 0;
  sourceLabel.value = '';

  const file = props.app.workspace.getActiveFile();
  if (!file || file.extension !== 'md') {
    message.value = 'Ouvrez un fichier de pièce.';
    return;
  }

  const isIndex   = file.name === 'index.md';
  const assembled = isIndex ? await tryAssembleFullPlay(props.app, file) : null;
  if (myGen !== gen) return;

  const content = assembled?.content ?? await props.app.vault.read(file);
  if (myGen !== gen) return;

  sourceLabel.value = assembled ? `📖 ${assembled.title}` : `📄 ${file.basename}`;

  const stats = countCharacterLines(content);
  if (stats.size === 0) {
    message.value = 'Aucune réplique trouvée. Utilisez **NOM :** pour marquer les répliques.';
    return;
  }

  const sorted = [...stats.entries()].sort((a, b) => b[1] - a[1]);
  const sum    = sorted.reduce((s, [, c]) => s + c, 0);
  const max    = sorted[0][1];

  message.value = null;
  total.value   = sum;
  rows.value    = sorted.map(([name, count]) => ({
    name,
    count,
    pct:   Math.round((count / sum) * 100),
    width: Math.round((count / max) * 100),
  }));
}

onMounted(refresh);
defineExpose({ refresh });
</script>

<template>
  <h4>🎭 Répliques par personnage</h4>

  <p v-if="message" class="theatre-no-data">{{ message }}</p>

  <template v-else>
    <p class="theatre-source-label">{{ sourceLabel }}</p>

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
        <tr v-for="row in rows" :key="row.name">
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

    <p class="theatre-total">Total : {{ total }} réplique{{ total > 1 ? 's' : '' }}</p>
    <button class="theatre-refresh-btn" @click="refresh">↻ Actualiser</button>
  </template>
</template>
