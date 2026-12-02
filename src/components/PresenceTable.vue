<script setup lang="ts">
import { computed } from 'vue';
import { groupBlocks, hasGroups } from '../groups';
import type { PresenceData } from '../presence-query';
import { plural } from '../plural';

const { data } = defineProps<{ data: PresenceData | null }>();
const emit = defineEmits<{ refresh: []; openScene: [index: number] }>();

const blocks  = computed(() => groupBlocks(data?.rows ?? [], row => row.group));
const grouped = computed(() => hasGroups(blocks.value));

function intensity(words: number): string {
  const max = data?.maxWords ?? 0;
  return max > 0 && words > 0 ? String(0.15 + 0.85 * (words / max)) : '0';
}

function cellTitle(name: string, scene: string, replies: number, words: number): string {
  return replies ? `${name} — ${scene} : ${plural(replies, 'réplique')}, ${plural(words, 'mot')}` : `${name} — ${scene} : absent`;
}
</script>

<template>
  <div class="theatre-presence">
    <div class="theatre-toolbar">
      <span class="theatre-toolbar-title">{{ data?.title }}</span>
      <button class="theatre-toolbar-btn" @click="emit('refresh')">↻ Actualiser</button>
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
              @click="emit('openScene', i)"
            >{{ scene.short }}</th>
            <th class="theatre-presence-total">Total</th>
          </tr>
        </thead>
        <tbody v-for="block in blocks" :key="block.group ?? ''">
          <tr v-if="grouped" class="theatre-group-row">
            <th :colspan="data.scenes.length + 2">{{ block.group ?? 'Sans groupe' }}</th>
          </tr>
          <tr v-for="row in block.items" :key="row.name">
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
              @click="emit('openScene', i)"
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
