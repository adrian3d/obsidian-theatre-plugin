<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useAutofocus } from '../composables/useAutofocus';

export interface CharacterRename {
  from:       string;
  to:         string;
  alsoInText: boolean;
}

const { characters, initialFrom, initialTo } = defineProps<{
  characters:  { name: string; count: number }[];
  initialFrom: string;
  initialTo:   string;
}>();
const emit = defineEmits<{ confirm: [rename: CharacterRename]; cancel: [] }>();

const from       = shallowRef(initialFrom || characters[0]?.name || '');
const to         = shallowRef(initialTo);
const alsoInText = shallowRef(true);
const submitted  = shallowRef(false);

useAutofocus('toInput', { select: true });

const target  = computed(() => to.value.trim());
const valid   = computed(() => from.value !== '' && target.value !== '' && target.value !== from.value);
const merging = computed(() => valid.value && characters.some(c => c.name === target.value));

function plural(count: number): string {
  return `${count} réplique${count > 1 ? 's' : ''}`;
}

// La coquille ferme la modale une fois le renommage fait : un second envoi renommerait deux fois.
function confirm(): void {
  if (!valid.value || submitted.value) return;
  submitted.value = true;
  emit('confirm', { from: from.value, to: target.value, alsoInText: alsoInText.value });
}
</script>

<template>
  <h3>Renommer un personnage</h3>

  <p class="theatre-modal-label">Personnage</p>
  <div class="theatre-character-grid">
    <button
      v-for="c in characters"
      :key="c.name"
      class="theatre-character-btn"
      :class="{ 'theatre-char-selected': from === c.name }"
      :title="plural(c.count)"
      @click="from = c.name"
    >{{ c.name }}</button>
  </div>

  <p class="theatre-modal-label">Nouveau nom</p>
  <div class="theatre-input-row">
    <input
      ref="toInput"
      type="text"
      class="theatre-character-input theatre-input-plain"
      v-model="to"
      @keydown.enter="confirm"
    />
  </div>

  <p v-if="merging" class="theatre-rename-warning">
    {{ target }} existe déjà : les répliques de {{ from }} lui seront attribuées.
  </p>

  <label class="theatre-option-label theatre-rename-option">
    <input type="checkbox" v-model="alsoInText" />
    Remplacer aussi le nom dans le texte (didascalies, répliques ; mot entier, même casse)
  </label>

  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn" @click="emit('cancel')">Annuler</button>
    <button class="theatre-confirm-btn" :disabled="!valid || submitted" @click="confirm">Renommer →</button>
  </div>
</template>
