<script setup lang="ts">
import { ref, onMounted } from 'vue';
import type { CharacterChoice } from '../characters';

const props = defineProps<{
  characters: CharacterChoice[];
  onSelect: (name: string) => void;
}>();

const input    = ref('');
const inputEl  = ref<HTMLInputElement | null>(null);

function go(): void {
  const name = input.value.trim().toLocaleUpperCase('fr-FR');
  if (name) props.onSelect(name);
}

function hint(c: CharacterChoice): string | undefined {
  if (!c.predicted) return c.description;
  return c.description ? `Suivant probable — ${c.description}` : 'Suivant probable';
}

onMounted(() => setTimeout(() => inputEl.value?.focus(), 50));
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
        @click="onSelect(c.name)"
      >{{ c.name }}</button>
    </div>
  </template>

  <p class="theatre-modal-label">Nouveau personnage :</p>
  <div class="theatre-input-row">
    <input
      ref="inputEl"
      type="text"
      placeholder="NOM DU PERSONNAGE"
      class="theatre-character-input"
      v-model="input"
      @keydown.enter="go"
    />
    <button class="theatre-confirm-btn" @click="go">Insérer →</button>
  </div>
</template>
