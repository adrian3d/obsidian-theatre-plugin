<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { relationMatrix } from '../relation-matrix';
import type { MatrixData } from '../relations-query';
import type { RelationStep } from '../relations';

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
const matrix      = computed(() => (data ? relationMatrix(data, moment.value) : null));

function arrow(step: RelationStep): string {
  return step.mutual ? '↔' : '→';
}

function cellTitle(a: string, b: string, shared: number, exchanged: number, rapport: RelationStep | null): string {
  const r = rapport ? `${rapport.from} ${arrow(rapport)} ${rapport.to} : ${rapport.nature} (${rapport.sceneTitle})` : `${a} → ${b} : aucun rapport noté`;
  return `${r}\n${shared} scène(s) ensemble · ${exchanged} réplique(s) échangée(s)`;
}
</script>

<template>
  <div class="theatre-matrix">
    <div class="theatre-reader-toolbar">
      <span class="theatre-reader-title">🔗 {{ data?.title }}</span>
      <span>
        <button v-if="canvas" class="theatre-refresh-btn" @click="emit('canvas', moment)">Carte à ce moment</button>
        <button class="theatre-refresh-btn" @click="emit('refresh')">↻ Actualiser</button>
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
            <tr>
              <th class="theatre-presence-corner">De ↓ vers →</th>
              <th v-for="name in matrix.characters" :key="name" class="theatre-matrix-head" @click="emit('openCharacter', name)">{{ name }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in matrix.cells" :key="matrix.characters[i]">
              <th class="theatre-presence-name" @click="emit('openCharacter', matrix.characters[i])">{{ matrix.characters[i] }}</th>
              <td
                v-for="(cell, j) in row"
                :key="matrix.characters[j]"
                class="theatre-matrix-cell"
                :class="{ 'theatre-matrix-self': !cell, 'theatre-matrix-empty': cell && !cell.rapport && !cell.shared }"
                :title="cell ? cellTitle(matrix.characters[i], matrix.characters[j], cell.shared, cell.exchanged, cell.rapport) : ''"
              >
                <template v-if="cell">
                  <button
                    v-if="cell.rapport"
                    type="button"
                    class="theatre-matrix-rapport"
                    @click="emit('openStep', cell.rapport.file, cell.rapport.line)"
                  >{{ cell.rapport.nature }}</button>
                  <span v-if="cell.shared" class="theatre-matrix-counts">{{ cell.shared }} sc. · {{ cell.exchanged }} rép.</span>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
