<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { plural } from '../plural';
import ModalButtons from './ModalButtons.vue';

const { missing, outdated } = defineProps<{
  missing:  { name: string; replies: number }[];
  /** Anciennes fiches qui recevront le bloc « Dans la pièce ». */
  outdated: number;
}>();
const emit = defineEmits<{ confirm: [names: string[]]; cancel: [] }>();

const chosen    = ref(new Set(missing.map(m => m.name)));
const submitted = shallowRef(false);
const valid     = computed(() => chosen.value.size > 0 || outdated > 0);

function toggle(name: string): void {
  if (!chosen.value.delete(name)) chosen.value.add(name);
}

function confirm(): void {
  if (!valid.value || submitted.value) return;
  submitted.value = true;
  emit('confirm', missing.map(m => m.name).filter(name => chosen.value.has(name)));
}
</script>

<template>
  <h3>Créer et compléter les fiches personnages</h3>
  <p class="theatre-hint">Décochez les petits rôles qui n’ont pas besoin de fiche : ils restent dans la distribution.</p>

  <div class="theatre-sheet-choices" @keydown.enter.prevent="confirm">
    <label v-for="(m, i) in missing" :key="m.name" class="theatre-option-label theatre-sheet-choice">
      <input
        type="checkbox"
        :checked="chosen.has(m.name)"
        :data-modal-autofocus="i === 0 ? '' : undefined"
        @change="toggle(m.name)"
      />
      <span class="theatre-choice-name">{{ m.name }}</span>
      <span class="theatre-sheet-choice-replies">{{ m.replies ? plural(m.replies, 'répl.', 'répl.') : 'muet' }}</span>
    </label>
  </div>

  <p v-if="outdated" class="theatre-hint theatre-sheet-outdated">
    {{ plural(outdated, 'ancienne fiche recevra', 'anciennes fiches recevront') }} le bloc « Dans la pièce ».
  </p>

  <ModalButtons label="Créer" :disabled="!valid || submitted" @confirm="confirm" @cancel="emit('cancel')" />
</template>
