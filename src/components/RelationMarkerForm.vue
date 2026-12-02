<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import type { Rapport } from '../relations';

const { characters, sceneCharacters, initialFrom } = defineProps<{
  characters:      string[];
  /** Personnages de la scène sous le curseur, proposés en premier. */
  sceneCharacters: string[];
  /** Rapports déjà employés dans la pièce, pour garder le même vocabulaire. */
  natures:         string[];
  initialFrom:     string;
}>();
const emit = defineEmits<{ confirm: [rapport: Rapport]; cancel: [] }>();

const ordered = computed(() => [...new Set([...sceneCharacters, ...characters])]);
const from    = shallowRef(initialFrom || ordered.value[0] || '');
const to      = shallowRef(ordered.value.find(n => n !== from.value) ?? '');
const mutual  = shallowRef(false);
const nature  = shallowRef('');
const note    = shallowRef('');

const valid = computed(() => !!from.value && !!to.value && from.value !== to.value && nature.value.trim() !== '');

function confirm(): void {
  if (!valid.value) return;
  emit('confirm', { from: from.value, to: to.value, mutual: mutual.value, nature: nature.value.trim(), note: note.value.trim() });
}
</script>

<template>
  <h3>Évolution d’une relation</h3>
  <p class="theatre-save-hint">Un repère dans la scène, à l’endroit où le rapport change : jamais exporté.</p>

  <div class="theatre-relation-row">
    <select class="dropdown" v-model="from">
      <option v-for="name in ordered" :key="name" :value="name">{{ name }}</option>
    </select>
    <span class="theatre-relation-direction">
      <button type="button" :class="{ 'is-selected': !mutual }" @click="mutual = false">→</button>
      <button type="button" class="theatre-relation-mutual" :class="{ 'is-selected': mutual }" @click="mutual = true">↔</button>
    </span>
    <select class="dropdown" v-model="to">
      <option v-for="name in ordered" :key="name" :value="name">{{ name }}</option>
    </select>
  </div>

  <p class="theatre-modal-label">Rapport</p>
  <input type="text" list="theatre-relation-natures" placeholder="Ex : méfiance, amour, trahison…" class="theatre-input-full" v-model="nature" @keydown.enter="confirm" />
  <datalist id="theatre-relation-natures">
    <option v-for="n in natures" :key="n" :value="n" />
  </datalist>

  <p class="theatre-modal-label">En une phrase (facultatif)</p>
  <input type="text" class="theatre-input-full theatre-relation-note" v-model="note" @keydown.enter="confirm" />

  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn" @click="emit('cancel')">Annuler</button>
    <button class="theatre-confirm-btn" :disabled="!valid" @click="confirm">Marquer →</button>
  </div>
</template>
