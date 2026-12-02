<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useAutofocus } from '../composables/useAutofocus';
import ModalButtons from './ModalButtons.vue';

export interface NewCarnetSheetSpec {
  sheet: string;
  name:  string;
}

const { initialSheet } = defineProps<{ sheets: { id: string; label: string }[]; initialSheet: string }>();
const emit = defineEmits<{ confirm: [spec: NewCarnetSheetSpec]; cancel: [] }>();

const sheet = shallowRef(initialSheet);
const name  = shallowRef('');
const valid = computed(() => name.value.trim() !== '');
useAutofocus('nameInput');

function confirm(): void {
  if (valid.value) emit('confirm', { sheet: sheet.value, name: name.value.trim() });
}
</script>

<template>
  <h3>Nouvelle fiche</h3>
  <p class="theatre-hint">Rangée avec la pièce (Personnages ou Carnet) : rien n’en est exporté.</p>

  <p class="theatre-modal-label">Genre</p>
  <div class="theatre-choices">
    <button
      v-for="s in sheets"
      :key="s.id"
      class="theatre-choice"
      :class="{ 'is-selected': sheet === s.id }"
      @click="sheet = s.id"
    >{{ s.label }}</button>
  </div>

  <p class="theatre-modal-label">Nom</p>
  <input
    ref="nameInput"
    type="text"
    placeholder="Nom de la fiche"
    class="theatre-input-full"
    v-model="name"
    @keydown.enter="confirm"
  />

  <ModalButtons label="Créer" :disabled="!valid" @confirm="confirm" @cancel="emit('cancel')" />
</template>
