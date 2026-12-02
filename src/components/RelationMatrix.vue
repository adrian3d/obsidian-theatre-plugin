<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { groupBlocks, hasGroups } from '../groups';
import { relationMatrix } from '../relation-matrix';
import type { MatrixData } from '../relations-query';
import type { RapportStep } from '../relations';
import { count, plural } from '../plural';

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
const matrix  = computed(() => (data ? relationMatrix({ ...data, characters: blocks.value.flatMap(b => b.items.map(c => c.name)) }, moment.value) : null));
/** Rang, dans la matrice, du premier personnage de chaque groupe. */
const starts  = computed(() => {
  let at = 0;
  return blocks.value.map(b => { const start = at; at += b.items.length; return { ...b, start }; });
});
const opensGroup = (i: number) => grouped.value && starts.value.some(b => b.start === i && i > 0);

function arrow(step: RapportStep): string {
  return step.mutual ? '↔' : '→';
}

function cellTitle(a: string, b: string, shared: number, exchanged: number, rapport: RapportStep | null): string {
  const r = rapport ? `${rapport.from} ${arrow(rapport)} ${rapport.to} : ${rapport.nature} (${rapport.sceneTitle})` : `${a} → ${b} : aucun rapport noté`;
  return `${r}\n${plural(shared, 'scène')} ensemble · ${plural(exchanged, 'réplique échangée', 'répliques échangées')}`;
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

      <div class="theatre-presence-scroll">
        <table class="theatre-matrix-table">
          <thead>
            <tr v-if="grouped" class="theatre-group-heads">
              <th></th>
              <th
                v-for="block in starts"
                :key="block.group ?? ''"
                :colspan="block.items.length"
                :class="{ 'theatre-group-start': block.start > 0 }"
              >{{ block.group ?? 'Sans groupe' }}</th>
            </tr>
            <tr>
              <th class="theatre-presence-corner">De ↓ vers →</th>
              <th
                v-for="(name, j) in matrix.characters"
                :key="name"
                class="theatre-matrix-head"
                :class="{ 'theatre-group-start': opensGroup(j) }"
                @click="emit('openCharacter', name)"
              >{{ name }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in matrix.cells" :key="matrix.characters[i]" :class="{ 'theatre-group-top': opensGroup(i) }">
              <th class="theatre-presence-name" @click="emit('openCharacter', matrix.characters[i])">{{ matrix.characters[i] }}</th>
              <td
                v-for="(cell, j) in row"
                :key="matrix.characters[j]"
                class="theatre-matrix-cell"
                :class="{ 'theatre-matrix-self': !cell, 'theatre-matrix-empty': cell && !cell.rapport && !cell.shared, 'theatre-group-start': opensGroup(j) }"
                :title="cell ? cellTitle(matrix.characters[i], matrix.characters[j], cell.shared, cell.exchanged, cell.rapport) : ''"
              >
                <template v-if="cell">
                  <button
                    v-if="cell.rapport"
                    type="button"
                    class="theatre-matrix-rapport"
                    @click="emit('openStep', cell.rapport.file, cell.rapport.line)"
                  >{{ cell.rapport.nature }}</button>
                  <span v-if="cell.shared" class="theatre-matrix-counts">{{ count(cell.shared) }} sc. · {{ count(cell.exchanged) }} répl.</span>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
