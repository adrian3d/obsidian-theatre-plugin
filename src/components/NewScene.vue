<script setup lang="ts">
import { ref, watch, onMounted } from 'vue';

const props = defineProps<{
  folderLabel: string;
  suggestedName: string;
  /** Renseigné quand la scène active a des scènes après elle dans le même dossier. */
  afterLabel: string | null;
  suggestedNameAfter: string | null;
  characters: string[];
  onConfirm: (name: string, stage: string, char: string, insertAfter: boolean) => void | Promise<void>;
  onCancel: () => void;
}>();

const name        = ref(props.suggestedName);
const stage       = ref('');
const selected    = ref('');               // '' = aucun
const insertAfter = ref(false);
const nameEl      = ref<HTMLInputElement | null>(null);
let   nameEdited  = false;

watch(insertAfter, after => {
  if (!nameEdited) name.value = after && props.suggestedNameAfter ? props.suggestedNameAfter : props.suggestedName;
});

function markNameEdited(): void {
  nameEdited = true;
}

async function go(): Promise<void> {
  const n = name.value.trim();
  if (!n) return;
  await props.onConfirm(n, stage.value.trim(), selected.value, insertAfter.value);
}

onMounted(() => setTimeout(() => { nameEl.value?.focus(); nameEl.value?.select(); }, 50));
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
    ref="nameEl"
    type="text"
    class="theatre-character-input theatre-filename-input"
    style="width:100%;box-sizing:border-box"
    v-model="name"
    @input="markNameEdited"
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
