<script setup lang="ts">
import ModalButtons from './ModalButtons.vue';

const { title, paragraphs, items = [], after = [], confirmLabel } = defineProps<{
  title:        string;
  paragraphs:   string[];
  /** Détail de ce qui sera fait, en liste, après les paragraphes. */
  items?:       string[];
  /** Paragraphes après la liste. */
  after?:       string[];
  confirmLabel: string;
}>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
</script>

<template>
  <h3>{{ title }}</h3>
  <p v-for="(p, i) in paragraphs" :key="i" class="theatre-confirm-text">{{ p }}</p>
  <ul v-if="items.length" class="theatre-confirm-items">
    <li v-for="item in items" :key="item">{{ item }}</li>
  </ul>
  <p v-for="(p, i) in after" :key="`after-${i}`" class="theatre-confirm-text theatre-confirm-after">{{ p }}</p>
  <ModalButtons :label="confirmLabel" @confirm="emit('confirm')" @cancel="emit('cancel')" />
</template>
