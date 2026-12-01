<script setup lang="ts">
import { ref, onMounted } from 'vue';

const props = defineProps<{
  folderLabel: string;
  suggestedName: string;
  characters: string[];
  onConfirm: (name: string, stage: string, char: string) => void | Promise<void>;
  onCancel: () => void;
}>();

const name     = ref(props.suggestedName);
const stage    = ref('');
const selected = ref('');               // '' = aucun
const nameEl   = ref<HTMLInputElement | null>(null);

async function go(): Promise<void> {
  const n = name.value.trim();
  if (!n) return;
  await props.onConfirm(n, stage.value.trim(), selected.value);
}

onMounted(() => setTimeout(() => { nameEl.value?.focus(); nameEl.value?.select(); }, 50));
</script>

<template>
  <h3>Nouvelle scène</h3>

  <p class="theatre-save-hint">Dans : {{ folderLabel }}</p>

  <p class="theatre-modal-label">Nom de la scène *</p>
  <input
    ref="nameEl"
    type="text"
    class="theatre-character-input theatre-filename-input"
    style="width:100%;box-sizing:border-box"
    v-model="name"
    @keydown.enter="go"
  />

  <p class="theatre-modal-label">Didascalie d'ouverture</p>
  <input
    type="text"
    placeholder="Ex : Le rideau se lève. La scène est vide."
    class="theatre-character-input theatre-filename-input"
    style="width:100%;box-sizing:border-box"
    v-model="stage"
  />

  <template v-if="characters.length > 0">
    <p class="theatre-modal-label">Premier personnage</p>
    <div class="theatre-character-grid">
      <button
        class="theatre-character-btn"
        :class="{ 'theatre-char-selected': selected === '' }"
        title="Aucun"
        @click="selected = ''"
      >—</button>
      <button
        v-for="char in characters"
        :key="char"
        class="theatre-character-btn"
        :class="{ 'theatre-char-selected': selected === char }"
        @click="selected = char"
      >{{ char }}</button>
    </div>
  </template>

  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn"  @click="onCancel">Annuler</button>
    <button class="theatre-confirm-btn" @click="go">Créer →</button>
  </div>
</template>
