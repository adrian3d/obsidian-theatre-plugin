<script setup lang="ts">
import { shallowRef } from 'vue';
import { useAutofocus } from '../composables/useAutofocus';

const { initialLabel } = defineProps<{ initialLabel: string }>();
const emit = defineEmits<{ confirm: [label: string]; cancel: [] }>();

const label = shallowRef(initialLabel);
useAutofocus('labelInput', { select: true });

function confirm(): void {
  const l = label.value.trim();
  if (l) emit('confirm', l);
}
</script>

<template>
  <h3>Enregistrer une version</h3>
  <p class="theatre-save-hint">La pièce entière est figée telle qu’elle est maintenant, dans le dossier Versions.</p>

  <p class="theatre-modal-label">Nom de la version</p>
  <input
    ref="labelInput"
    type="text"
    class="theatre-character-input theatre-input-plain theatre-input-full"
    v-model="label"
    @keydown.enter="confirm"
  />

  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn"  @click="emit('cancel')">Annuler</button>
    <button class="theatre-confirm-btn" @click="confirm">Enregistrer →</button>
  </div>
</template>
