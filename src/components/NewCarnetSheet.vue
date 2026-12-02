<script setup lang="ts">
import { shallowRef } from 'vue';
import type { CarnetSheet } from '../carnet';
import { useAutofocus } from '../composables/useAutofocus';

export interface NewCarnetSheetSpec {
  sheet: string;
  name:  string;
}

const { initialSheet } = defineProps<{ sheets: CarnetSheet[]; initialSheet: string }>();
const emit = defineEmits<{ confirm: [spec: NewCarnetSheetSpec]; cancel: [] }>();

const sheet = shallowRef(initialSheet);
const name  = shallowRef('');
useAutofocus('nameInput');

function confirm(): void {
  const n = name.value.trim();
  if (n) emit('confirm', { sheet: sheet.value, name: n });
}
</script>

<template>
  <h3>Nouvelle fiche du carnet</h3>
  <p class="theatre-save-hint">Rangée dans le carnet de la pièce : rien n’en est exporté.</p>

  <p class="theatre-modal-label">Genre</p>
  <div class="theatre-character-grid">
    <button
      v-for="s in sheets"
      :key="s.id"
      class="theatre-character-btn"
      :class="{ 'theatre-char-selected': sheet === s.id }"
      @click="sheet = s.id"
    >{{ s.label }}</button>
  </div>

  <p class="theatre-modal-label">Nom</p>
  <input
    ref="nameInput"
    type="text"
    placeholder="Ex : Le quai de la gare"
    class="theatre-character-input theatre-input-plain theatre-input-full"
    v-model="name"
    @keydown.enter="confirm"
  />

  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn"  @click="emit('cancel')">Annuler</button>
    <button class="theatre-confirm-btn" @click="confirm">Créer →</button>
  </div>
</template>
