<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { nameKey } from '../cast';
import type { CharacterChoice } from '../characters';
import { useAutofocus } from '../composables/useAutofocus';

defineProps<{ characters: CharacterChoice[] }>();
const emit = defineEmits<{ select: [name: string] }>();

const typed = shallowRef('');
const valid = computed(() => typed.value.trim() !== '');
useAutofocus('nameInput');

function selectTyped(): void {
  if (valid.value) emit('select', nameKey(typed.value));
}

function hint(c: CharacterChoice): string | undefined {
  if (!c.predicted) return c.description;
  return c.description ? `Suivant probable — ${c.description}` : 'Suivant probable';
}
</script>

<template>
  <h3>Insérer une réplique</h3>

  <template v-if="characters.length > 0">
    <p class="theatre-modal-label">Personnages de la pièce</p>
    <div class="theatre-choices">
      <button
        v-for="c in characters"
        :key="c.name"
        class="theatre-choice theatre-choice-name"
        :class="{ 'theatre-choice-predicted': c.predicted }"
        :title="hint(c)"
        @click="emit('select', c.name)"
      >{{ c.name }}</button>
    </div>
  </template>

  <p class="theatre-modal-label">Nouveau personnage</p>
  <div class="theatre-input-row">
    <input
      ref="nameInput"
      type="text"
      placeholder="NOM DU PERSONNAGE"
      class="theatre-input-name"
      v-model="typed"
      @keydown.enter="selectTyped"
    />
    <button class="mod-cta theatre-confirm-btn" :disabled="!valid" @click="selectTyped">Insérer</button>
  </div>
</template>
