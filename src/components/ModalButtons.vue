<script setup lang="ts">
const { label, disabled = false } = defineProps<{ label: string; disabled?: boolean }>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
</script>

<template>
  <div class="modal-button-container">
    <button class="mod-cta theatre-confirm-btn" :disabled="disabled" @click="emit('confirm')">{{ label }}</button>
    <button class="mod-cancel theatre-cancel-btn" @click="emit('cancel')">Annuler</button>
  </div>
</template>
