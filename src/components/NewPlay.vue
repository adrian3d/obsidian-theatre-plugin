<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import type { NewPlaySpec } from '../new-play';
import { useAutofocus } from '../composables/useAutofocus';
import ModalButtons from './ModalButtons.vue';

const { initialAuthor } = defineProps<{ initialAuthor: string }>();
const emit = defineEmits<{ confirm: [spec: NewPlaySpec]; cancel: [] }>();

const title   = shallowRef('');
const author  = shallowRef(initialAuthor);
const castRaw = shallowRef('');
const acts    = shallowRef(1);
const scenes  = shallowRef(1);
const valid   = computed(() => title.value.trim() !== '');

useAutofocus('titleInput');

function confirm(): void {
  if (!valid.value) return;
  emit('confirm', {
    title:  title.value.trim(),
    author: author.value.trim(),
    cast:   castRaw.value.split('\n').map(s => s.trim()).filter(Boolean),
    acts:   Math.max(0, Number(acts.value) || 0),
    scenes: Math.max(1, Number(scenes.value) || 1),
  });
}
</script>

<template>
  <h3>Nouvelle pièce</h3>

  <p class="theatre-modal-label">Titre</p>
  <input
    ref="titleInput"
    type="text"
    placeholder="Ex : Les silences"
    class="theatre-input-full"
    v-model="title"
    @keydown.enter="confirm"
  />

  <p class="theatre-modal-label">Auteur (facultatif)</p>
  <input type="text" placeholder="Votre nom" class="theatre-input-full" v-model="author" @keydown.enter="confirm" />

  <p class="theatre-modal-label">Personnages (facultatif)</p>
  <textarea class="theatre-textarea" placeholder="ALICE, sa sœur&#10;BOB, un voisin&#10;CHARLIE" v-model="castRaw" />
  <p class="theatre-hint">Un par ligne, la description après une virgule.</p>

  <div class="theatre-init-grid">
    <div>
      <p class="theatre-modal-label">Actes (0 = sans acte)</p>
      <input type="number" class="theatre-input-full" min="0" max="10" v-model.number="acts" @keydown.enter="confirm" />
    </div>
    <div>
      <p class="theatre-modal-label">Scènes par acte</p>
      <input type="number" class="theatre-input-full" min="1" max="20" v-model.number="scenes" @keydown.enter="confirm" />
    </div>
  </div>

  <ModalButtons label="Créer" :disabled="!valid" @confirm="confirm" @cancel="emit('cancel')" />
</template>
