<script setup lang="ts">
import { ref, onMounted } from 'vue';

const props = defineProps<{
  characters: string[];
  onSelect: (name: string) => void;
}>();

const input    = ref('');
const inputEl  = ref<HTMLInputElement | null>(null);

function go(): void {
  const name = input.value.trim().toUpperCase();
  if (name) props.onSelect(name);
}

onMounted(() => setTimeout(() => inputEl.value?.focus(), 50));
</script>

<template>
  <h3>Insérer une réplique</h3>

  <template v-if="characters.length > 0">
    <p class="theatre-modal-label">Personnages existants :</p>
    <div class="theatre-character-grid">
      <button
        v-for="char in characters"
        :key="char"
        class="theatre-character-btn"
        @click="onSelect(char)"
      >{{ char }}</button>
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
