<script setup lang="ts">
import { ref, onMounted } from 'vue';

const props = defineProps<{
  initialLabel: string;
  onConfirm: (label: string) => void | Promise<void>;
  onCancel: () => void;
}>();

const label   = ref(props.initialLabel);
const labelEl = ref<HTMLInputElement | null>(null);

async function go(): Promise<void> {
  const l = label.value.trim();
  if (l) await props.onConfirm(l);
}

onMounted(() => setTimeout(() => { labelEl.value?.focus(); labelEl.value?.select(); }, 50));
</script>

<template>
  <h3>Enregistrer une version</h3>
  <p class="theatre-save-hint">La pièce entière est figée telle qu’elle est maintenant, dans le dossier Versions.</p>

  <p class="theatre-modal-label">Nom de la version</p>
  <input
    ref="labelEl"
    type="text"
    class="theatre-character-input theatre-input-plain"
    style="width:100%;box-sizing:border-box"
    v-model="label"
    @keydown.enter="go"
  />

  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn"  @click="onCancel">Annuler</button>
    <button class="theatre-confirm-btn" @click="go">Enregistrer →</button>
  </div>
</template>
