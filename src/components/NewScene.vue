<script setup lang="ts">
import { shallowRef, watch } from 'vue';
import type { NewSceneSpec } from '../new-scene';
import { useAutofocus } from '../composables/useAutofocus';

const { suggestedName, suggestedNameAfter } = defineProps<{
  folderLabel:        string;
  suggestedName:      string;
  /** Renseigné quand la scène active a des scènes après elle dans le même dossier. */
  afterLabel:         string | null;
  suggestedNameAfter: string | null;
  characters:         string[];
}>();
const emit = defineEmits<{ confirm: [spec: NewSceneSpec]; cancel: [] }>();

const name        = shallowRef(suggestedName);
const stage       = shallowRef('');
const character   = shallowRef('');
const insertAfter = shallowRef(false);
let   nameEdited  = false;

function markNameEdited(): void {
  nameEdited = true;
}

useAutofocus('nameInput', { select: true });

watch(insertAfter, after => {
  if (!nameEdited) name.value = after && suggestedNameAfter ? suggestedNameAfter : suggestedName;
});

function confirm(): void {
  const n = name.value.trim();
  if (!n) return;
  emit('confirm', { name: n, stage: stage.value.trim(), character: character.value, insertAfter: insertAfter.value });
}
</script>

<template>
  <h3>Nouvelle scène</h3>

  <p class="theatre-save-hint">Dans : {{ folderLabel }}</p>

  <label v-if="afterLabel" class="theatre-option-label theatre-after-option">
    <input type="checkbox" v-model="insertAfter" />
    Insérer après « {{ afterLabel }} » (les scènes suivantes sont renumérotées)
  </label>

  <p class="theatre-modal-label">Nom de la scène *</p>
  <input
    ref="nameInput"
    type="text"
    class="theatre-character-input theatre-filename-input theatre-input-full"
    v-model="name"
    @input="markNameEdited"
    @keydown.enter="confirm"
  />

  <p class="theatre-modal-label">Didascalie d’ouverture</p>
  <input
    type="text"
    placeholder="Ex : Le rideau se lève. La scène est vide."
    class="theatre-character-input theatre-filename-input theatre-input-full"
    v-model="stage"
  />

  <template v-if="characters.length > 0">
    <p class="theatre-modal-label">Premier personnage</p>
    <div class="theatre-character-grid">
      <button
        class="theatre-character-btn"
        :class="{ 'theatre-char-selected': character === '' }"
        title="Aucun"
        @click="character = ''"
      >—</button>
      <button
        v-for="c in characters"
        :key="c"
        class="theatre-character-btn"
        :class="{ 'theatre-char-selected': character === c }"
        @click="character = c"
      >{{ c }}</button>
    </div>
  </template>

  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn"  @click="emit('cancel')">Annuler</button>
    <button class="theatre-confirm-btn" @click="confirm">Créer →</button>
  </div>
</template>
