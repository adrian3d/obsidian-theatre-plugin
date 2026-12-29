<script setup lang="ts">
import { computed } from 'vue';
import { hasSavedName, isBuiltinName, type SavedLayout } from '../../layout';

const { saved } = defineProps<{ saved: readonly SavedLayout[] }>();
const name = defineModel<string>('name', { required: true });
const emit = defineEmits<{ save: [name: string] }>();

const error     = computed(() => isBuiltinName(name.value) ? 'Ce nom est celui d’un modèle fourni.' : '');
const replacing = computed(() => hasSavedName([...saved], name.value));
const canSave   = computed(() => name.value.trim() !== '' && !error.value);

function save(): void {
  if (canSave.value) emit('save', name.value.trim());
}
</script>

<template>
  <div class="theatre-layout-save">
    <input
      type="text"
      placeholder="Nom du modèle"
      data-modal-enter="native"
      v-model="name"
      @keydown.enter.prevent="save"
    />
    <button type="button" :disabled="!canSave" @click="save">
      {{ replacing ? 'Remplacer le modèle' : 'Enregistrer comme modèle' }}
    </button>
  </div>
  <p v-if="error" class="theatre-layout-hint">{{ error }}</p>
</template>
