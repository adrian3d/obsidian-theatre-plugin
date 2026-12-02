<script setup lang="ts">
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
  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn" @click="emit('cancel')">Annuler</button>
    <button class="theatre-confirm-btn" @click="emit('confirm')">{{ confirmLabel }}</button>
  </div>
</template>
