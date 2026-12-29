<script setup lang="ts">
import { computed } from 'vue';
import { groupBlocks, groupLabel, hasGroups, inFilter } from '../groups';
import { useGroupFilter } from '../composables/useGroupFilter';
import GroupSelect from './GroupSelect.vue';
import type { PresenceData } from '../presence-query';
import { plural } from '../plural';

const { data } = defineProps<{ data: PresenceData | null }>();
const emit = defineEmits<{ refresh: []; openScene: [index: number] }>();

const blocks  = computed(() => groupBlocks(data?.rows ?? [], row => row.group));
const grouped = computed(() => hasGroups(blocks.value));

const shown   = useGroupFilter(blocks);
const visible = computed(() => blocks.value.filter(b => inFilter(b.group, shown.value)));

type Row = PresenceData['rows'][number];
const sceneWords = computed(() => data?.scenes.map((_, i) => data.rows.reduce((n, r) => n + r.words[i], 0)) ?? []);
const playWords  = computed(() => sceneWords.value.reduce((n, w) => n + w, 0));
const groupWords = (rows: Row[], i: number) => rows.reduce((n, r) => n + r.words[i], 0);
const percent    = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
/** Part des mots de chaque scène que le groupe prononce : l'équilibre entre les camps, scène par scène. */
const shares = (rows: Row[]) => sceneWords.value.map((total, i) => percent(groupWords(rows, i), total));
const totalShare = (rows: Row[]) => percent(rows.reduce((n, r) => n + r.words.reduce((a, w) => a + w, 0), 0), playWords.value);

function intensity(words: number): string {
  const max = data?.maxWords ?? 0;
  return max > 0 && words > 0 ? String(0.15 + 0.85 * (words / max)) : '0';
}

function shareTitle(group: string, scene: string, rows: Row[], i: number): string {
  return `${group} — ${scene} : ${plural(groupWords(rows, i), 'mot')} sur ${plural(sceneWords.value[i], 'mot')}`;
}

function cellTitle(name: string, scene: string, replies: number, words: number): string {
  return replies ? `${name} — ${scene} : ${plural(replies, 'réplique')}, ${plural(words, 'mot')}` : `${name} — ${scene} : absent`;
}
</script>

<template>
  <div class="theatre-presence">
    <div class="theatre-toolbar">
      <span class="theatre-toolbar-title">{{ data?.title }}</span>
      <span class="theatre-toolbar-actions">
        <GroupSelect v-if="grouped && !data?.message" v-model="shown" :blocks="blocks" all="Tous les groupes" class="theatre-group-shown" />
        <button class="theatre-toolbar-btn" @click="emit('refresh')">↻ Actualiser</button>
      </span>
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
            >
              <button
                type="button"
                class="theatre-action-button"
                :aria-label="`Ouvrir la scène ${scene.title}`"
              >{{ scene.short }}</button>
            </th>
            <th class="theatre-presence-total">Total</th>
          </tr>
        </thead>
        <tbody v-for="block in visible" :key="block.group ?? ''">
          <tr v-if="grouped" class="theatre-group-row">
            <th>{{ groupLabel(block.group) }}</th>
            <td
              v-for="(share, i) in shares(block.items)"
              :key="i"
              class="theatre-group-share"
              :title="shareTitle(groupLabel(block.group), data.scenes[i].title, block.items, i)"
            >{{ share ? `${share}%` : '' }}</td>
            <td class="theatre-group-share theatre-presence-total">{{ totalShare(block.items) }}%</td>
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
            >
              <button
                type="button"
                class="theatre-action-button"
                :aria-label="cellTitle(row.name, data.scenes[i].title, n, row.words[i])"
              >{{ n || '' }}</button>
            </td>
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
