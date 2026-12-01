<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';

const props = defineProps<{
  characters: { name: string; count: number }[];
  initialFrom: string;
  initialTo: string;
  onConfirm: (from: string, to: string, alsoInText: boolean) => void | Promise<void>;
  onCancel: () => void;
}>();

const from       = ref(props.initialFrom || props.characters[0]?.name || '');
const to         = ref(props.initialTo);
const alsoInText = ref(true);
const busy       = ref(false);
const toEl       = ref<HTMLInputElement | null>(null);

const target  = computed(() => to.value.trim());
const valid   = computed(() => from.value !== '' && target.value !== '' && target.value !== from.value);
const merging = computed(() => valid.value && props.characters.some(c => c.name === target.value));

async function go(): Promise<void> {
  if (!valid.value || busy.value) return;
  busy.value = true;
  try {
    await props.onConfirm(from.value, target.value, alsoInText.value);
  } finally {
    busy.value = false;
  }
}

onMounted(() => setTimeout(() => { toEl.value?.focus(); toEl.value?.select(); }, 50));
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
      :title="`${c.count} réplique${c.count > 1 ? 's' : ''}`"
      @click="from = c.name"
    >{{ c.name }}</button>
  </div>

  <p class="theatre-modal-label">Nouveau nom</p>
  <div class="theatre-input-row">
    <input
      ref="toEl"
      type="text"
      class="theatre-character-input theatre-input-plain"
      v-model="to"
      @keydown.enter="go"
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
    <button class="theatre-cancel-btn" @click="onCancel">Annuler</button>
    <button class="theatre-confirm-btn" :disabled="!valid || busy" @click="go">Renommer →</button>
  </div>
</template>
