<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { nameKey } from '../cast';
import { plural } from '../plural';
import { useAutofocus } from '../composables/useAutofocus';
import ModalButtons from './ModalButtons.vue';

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

const target  = computed(() => to.value.trim() ? nameKey(to.value) : '');
const valid   = computed(() => from.value !== '' && target.value !== '' && target.value !== from.value);
const merging = computed(() => valid.value && characters.some(c => c.name === target.value));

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
  <div class="theatre-choices">
    <button
      v-for="c in characters"
      :key="c.name"
      class="theatre-choice theatre-choice-name"
      :class="{ 'is-selected': from === c.name }"
      :title="plural(c.count, 'réplique')"
      @click="from = c.name"
    >{{ c.name }}</button>
  </div>

  <p class="theatre-modal-label">Nouveau nom</p>
  <input
    ref="toInput"
    type="text"
    class="theatre-input-full theatre-input-name"
    v-model="to"
    @keydown.enter="confirm"
  />

  <p v-if="merging" class="theatre-rename-warning">
    {{ target }} existe déjà : les répliques de {{ from }} lui seront attribuées.
  </p>

  <label class="theatre-option-label theatre-rename-option">
    <input type="checkbox" v-model="alsoInText" />
    Remplacer aussi le nom dans le texte (didascalies, répliques ; mot entier, même casse)
  </label>

  <ModalButtons label="Renommer" :disabled="!valid || submitted" @confirm="confirm" @cancel="emit('cancel')" />
</template>
