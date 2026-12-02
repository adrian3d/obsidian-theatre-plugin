<script setup lang="ts">
import { shallowRef } from 'vue';
import type { CharacterChoice } from '../characters';
import { useAutofocus } from '../composables/useAutofocus';

defineProps<{ characters: CharacterChoice[] }>();
const emit = defineEmits<{ select: [name: string] }>();

const typed = shallowRef('');
useAutofocus('nameInput');

function selectTyped(): void {
  const name = typed.value.trim().toLocaleUpperCase('fr-FR');
  if (name) emit('select', name);
}

function hint(c: CharacterChoice): string | undefined {
  if (!c.predicted) return c.description;
  return c.description ? `Suivant probable — ${c.description}` : 'Suivant probable';
}
</script>

<template>
  <h3>Insérer une réplique</h3>

  <template v-if="characters.length > 0">
    <p class="theatre-modal-label">Personnages de la pièce :</p>
    <div class="theatre-character-grid">
      <button
        v-for="c in characters"
        :key="c.name"
        class="theatre-character-btn"
        :class="{ 'theatre-char-predicted': c.predicted }"
        :title="hint(c)"
        @click="emit('select', c.name)"
      >{{ c.name }}</button>
    </div>
  </template>

  <p class="theatre-modal-label">Nouveau personnage :</p>
  <div class="theatre-input-row">
    <input
      ref="nameInput"
      type="text"
      placeholder="NOM DU PERSONNAGE"
      class="theatre-character-input"
      v-model="typed"
      @keydown.enter="selectTyped"
    />
    <button class="theatre-confirm-btn" @click="selectTyped">Insérer →</button>
  </div>
</template>
