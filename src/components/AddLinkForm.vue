<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import type { LinkChoice } from '../relation-ops';

export interface AddLinkSpec {
  from:   string;
  /** Rang dans `choices`. */
  choice: number;
  to:     string;
}

const { characters, initialFrom } = defineProps<{ characters: string[]; choices: LinkChoice[]; initialFrom: string }>();
const emit = defineEmits<{ confirm: [spec: AddLinkSpec]; cancel: [] }>();

const from   = shallowRef(initialFrom || characters[0] || '');
const choice = shallowRef(0);
const to     = shallowRef(characters.find(n => n !== from.value) ?? '');

const valid = computed(() => !!from.value && !!to.value && from.value !== to.value);

function confirm(): void {
  if (valid.value) emit('confirm', { from: from.value, choice: Number(choice.value), to: to.value });
}
</script>

<template>
  <h3>Lien entre personnages</h3>
  <p class="theatre-save-hint">Écrit dans les deux fiches à la fois (parenté, mariage, fratrie…).</p>

  <div class="theatre-relation-row">
    <select class="dropdown" v-model="from">
      <option v-for="name in characters" :key="name" :value="name">{{ name }}</option>
    </select>
    <select class="dropdown" v-model="choice">
      <option v-for="(c, i) in choices" :key="c.label" :value="i">{{ c.label }}</option>
    </select>
    <select class="dropdown" v-model="to">
      <option v-for="name in characters" :key="name" :value="name">{{ name }}</option>
    </select>
  </div>

  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn" @click="emit('cancel')">Annuler</button>
    <button class="theatre-confirm-btn" :disabled="!valid" @click="confirm">Lier →</button>
  </div>
</template>
