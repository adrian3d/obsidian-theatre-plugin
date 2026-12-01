<script setup lang="ts">
import { ref, onMounted } from 'vue';
import type { PresenceData } from '../presence-view';

const props = defineProps<{
  load: () => Promise<PresenceData>;
  onOpenScene: (index: number) => void;
}>();

const data = ref<PresenceData | null>(null);
let gen = 0; // annule les rendus obsolètes quand plusieurs rafraîchissements se chevauchent

async function refresh(): Promise<void> {
  const myGen = ++gen;
  const next  = await props.load();
  if (myGen === gen) data.value = next;
}

function intensity(words: number): string {
  const max = data.value?.maxWords ?? 0;
  return max > 0 && words > 0 ? String(0.15 + 0.85 * (words / max)) : '0';
}

function cellTitle(name: string, scene: string, replies: number, words: number): string {
  return replies ? `${name} — ${scene} : ${replies} réplique${replies > 1 ? 's' : ''}, ${words} mots` : `${name} — ${scene} : absent`;
}

onMounted(refresh);
defineExpose({ refresh });
</script>

<template>
  <div class="theatre-presence">
    <div class="theatre-reader-toolbar">
      <span class="theatre-reader-title">🎭 {{ data?.title }}</span>
      <button class="theatre-refresh-btn" @click="refresh">↻ Actualiser</button>
    </div>

    <p v-if="data?.message" class="theatre-no-data">{{ data.message }}</p>

    <div v-else-if="data" class="theatre-presence-scroll">
      <table class="theatre-presence-table">
        <thead>
          <tr v-if="data.acts.length">
            <th></th>
            <th v-for="(act, i) in data.acts" :key="i" :colspan="act.span" class="theatre-presence-act">{{ act.title }}</th>
            <th></th>
          </tr>
          <tr>
            <th class="theatre-presence-corner">Personnage</th>
            <th
              v-for="(scene, i) in data.scenes"
              :key="i"
              class="theatre-presence-scene"
              :title="scene.title"
              @click="onOpenScene(i)"
            >{{ scene.short }}</th>
            <th class="theatre-presence-total">Total</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in data.rows" :key="row.name">
            <th
              class="theatre-presence-name"
              :class="{ 'theatre-colored': row.hue !== null }"
              :style="row.hue !== null ? { '--theatre-hue': String(row.hue) } : {}"
            >{{ row.name }}</th>
            <td
              v-for="(n, i) in row.replies"
              :key="i"
              class="theatre-presence-cell"
              :class="{ 'theatre-presence-empty': !n }"
              :style="{ '--presence': intensity(row.words[i]) }"
              :title="cellTitle(row.name, data.scenes[i].title, n, row.words[i])"
              @click="onOpenScene(i)"
            >{{ n || '' }}</td>
            <td class="theatre-presence-total">{{ row.total }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th>Répliques</th>
            <td v-for="(scene, i) in data.scenes" :key="i" class="theatre-presence-total">{{ scene.replies }}</td>
            <td></td>
          </tr>
        </tfoot>
      </table>
    </div>
  </div>
</template>
