<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { groupBlocks, groupLabel, hasGroups, inFilter } from '../groups';
import { RelationMatrixIndex, sharedCounts, sharedText } from '../relation-matrix';
import type { MatrixData } from '../relations-query';
import type { RapportStep } from '../relations';
import { useGroupFilter } from '../composables/useGroupFilter';
import GroupMatrix from './GroupMatrix.vue';
import GroupSelect from './GroupSelect.vue';

const { data, canvas = false } = defineProps<{ data: MatrixData | null; canvas?: boolean }>();
const emit = defineEmits<{
  refresh:       [];
  openStep:      [file: string, line: number | null];
  openCharacter: [name: string];
  canvas:        [upTo: number];
}>();

const last   = computed(() => (data ? data.scenes.length - 1 : -1));
const moment = shallowRef(-1);
// Le curseur commence à la fin de la pièce, et y revient si la pièce change de longueur.
watch(last, value => { moment.value = value; }, { immediate: true });

const momentLabel = computed(() => (moment.value < 0 ? 'Au lever du rideau' : data?.scenes[moment.value]?.title ?? ''));
// Les personnages d'un même groupe côte à côte, en lignes comme en colonnes.
const blocks  = computed(() => groupBlocks(data?.characters.map((name, i) => ({ name, group: data.groups[i] ?? null })) ?? [], c => c.group));
const grouped = computed(() => hasGroups(blocks.value));
const matrixIndex = computed(() => (data ? new RelationMatrixIndex({
  ...data,
  characters: blocks.value.flatMap(b => b.items.map(c => c.name)),
}) : null));
const matrix = computed(() => matrixIndex.value?.relation(moment.value) ?? null);

const byGroup   = shallowRef(false);
const fromGroup = useGroupFilter(blocks);
const toGroup   = useGroupFilter(blocks);
watch(grouped, value => { if (!value) byGroup.value = false; });

/** Les blocs retenus par un filtre, avec le rang dans la matrice de chacun de leurs personnages. */
function visible(filter: string) {
  let at = 0;
  return blocks.value
    .map(b => { const start = at; at += b.items.length; return { ...b, indexes: b.items.map((_, k) => start + k) }; })
    .filter(b => inFilter(b.group, filter));
}
const rows    = computed(() => visible(fromGroup.value));
const columns = computed(() => visible(toGroup.value));
/** Les personnages retenus ; `start` : le premier d'un groupe après un autre, qu'un filet sépare du précédent. */
const lineUp = (list: { indexes: number[] }[]) => list.flatMap((b, k) => b.indexes.map((index, n) => ({
  index, name: matrix.value!.characters[index], start: grouped.value && k > 0 && n === 0,
})));
const heads = computed(() => (matrix.value ? lineUp(columns.value) : []));
const table = computed(() => (matrix.value ? lineUp(rows.value).map(row => ({
  ...row,
  cells: heads.value.map(col => ({ ...col, cell: matrix.value!.cells[row.index][col.index] })),
})) : []));

const groupNames = computed(() => blocks.value.map(b => groupLabel(b.group)));
const groupDefinitions = computed(() => blocks.value.map((b, k) => ({
  name: groupNames.value[k], members: b.items.map(c => c.name),
})));
const groupCells = computed(() => (data && byGroup.value && matrixIndex.value
  ? matrixIndex.value.group(groupDefinitions.value, moment.value)
  : []));

function arrow(step: RapportStep): string {
  return step.mutual ? '↔' : '→';
}

function cellTitle(a: string, b: string, shared: number, exchanged: number, rapport: RapportStep | null): string {
  const r = rapport ? `${rapport.from} ${arrow(rapport)} ${rapport.to} : ${rapport.nature} (${rapport.sceneTitle})` : `${a} → ${b} : aucun rapport noté`;
  return `${r}\n${sharedText(shared, exchanged)}`;
}
</script>

<template>
  <div class="theatre-matrix">
    <div class="theatre-toolbar">
      <span class="theatre-toolbar-title">{{ data?.title }}</span>
      <span class="theatre-toolbar-actions">
        <button v-if="canvas" class="theatre-toolbar-btn" @click="emit('canvas', moment)">Carte à ce moment</button>
        <button class="theatre-toolbar-btn" @click="emit('refresh')">↻ Actualiser</button>
      </span>
    </div>

    <template v-if="data && matrix">
      <label class="theatre-matrix-moment">
        <span>Jusqu’à : <strong>{{ momentLabel }}</strong></span>
        <input type="range" :min="-1" :max="last" step="1" v-model.number="moment" />
      </label>

      <div v-if="grouped" class="theatre-group-filters">
        <span class="theatre-choices">
          <button type="button" class="theatre-choice" :class="{ 'is-selected': !byGroup }" @click="byGroup = false">Par personnage</button>
          <button type="button" class="theatre-choice" :class="{ 'is-selected': byGroup }" @click="byGroup = true">Par groupe</button>
        </span>
        <template v-if="!byGroup">
          <label>De <GroupSelect v-model="fromGroup" :blocks="blocks" all="tous les groupes" class="theatre-group-from" /></label>
          <label>vers <GroupSelect v-model="toGroup" :blocks="blocks" all="tous les groupes" class="theatre-group-to" /></label>
        </template>
      </div>

      <div class="theatre-presence-scroll">
        <GroupMatrix v-if="byGroup" :groups="groupNames" :cells="groupCells" />

        <table v-else class="theatre-matrix-table">
          <thead>
            <tr v-if="grouped" class="theatre-group-heads">
              <th></th>
              <th
                v-for="(block, k) in columns"
                :key="block.group ?? ''"
                :colspan="block.items.length"
                :class="{ 'theatre-group-start': k > 0 }"
              >{{ groupLabel(block.group) }}</th>
            </tr>
            <tr>
              <th class="theatre-presence-corner">De ↓ vers →</th>
              <th
                v-for="head in heads"
                :key="head.name"
                class="theatre-matrix-head"
                :class="{ 'theatre-group-start': head.start }"
                @click="emit('openCharacter', head.name)"
              >
                <button
                  type="button"
                  class="theatre-action-button"
                  :aria-label="`Ouvrir la fiche de ${head.name}`"
                >{{ head.name }}</button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in table" :key="row.name" :class="{ 'theatre-group-top': row.start }">
              <th class="theatre-presence-name" @click="emit('openCharacter', row.name)">
                <button
                  type="button"
                  class="theatre-action-button"
                  :aria-label="`Ouvrir la fiche de ${row.name}`"
                >{{ row.name }}</button>
              </th>
              <td
                v-for="{ name, start, cell } in row.cells"
                :key="name"
                class="theatre-matrix-cell"
                :class="{ 'theatre-matrix-self': !cell, 'theatre-matrix-empty': cell && !cell.rapport && !cell.shared, 'theatre-group-start': start }"
                :title="cell ? cellTitle(row.name, name, cell.shared, cell.exchanged, cell.rapport) : ''"
              >
                <template v-if="cell">
                  <button
                    v-if="cell.rapport"
                    type="button"
                    class="theatre-matrix-rapport"
                    @click="emit('openStep', cell.rapport.file, cell.rapport.line)"
                  >{{ cell.rapport.nature }}</button>
                  <span v-if="cell.shared" class="theatre-matrix-counts">{{ sharedCounts(cell.shared, cell.exchanged) }}</span>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
