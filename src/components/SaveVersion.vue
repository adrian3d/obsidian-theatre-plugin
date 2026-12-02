<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useAutofocus } from '../composables/useAutofocus';
import ModalButtons from './ModalButtons.vue';

const { initialLabel } = defineProps<{ initialLabel: string }>();
const emit = defineEmits<{ confirm: [label: string]; cancel: [] }>();

const label = shallowRef(initialLabel);
const valid = computed(() => label.value.trim() !== '');
useAutofocus('labelInput', { select: true });

function confirm(): void {
  if (valid.value) emit('confirm', label.value.trim());
}
</script>

<template>
  <h3>Enregistrer une version de la pièce</h3>
  <p class="theatre-hint">La pièce entière est figée telle qu’elle est maintenant, dans le dossier Versions.</p>

  <p class="theatre-modal-label">Nom de la version</p>
  <input
    ref="labelInput"
    type="text"
    class="theatre-input-full"
    v-model="label"
    @keydown.enter="confirm"
  />

  <ModalButtons label="Enregistrer" :disabled="!valid" @confirm="confirm" @cancel="emit('cancel')" />
</template>
