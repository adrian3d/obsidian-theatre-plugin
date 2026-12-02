<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import type { NewPlaySpec } from '../new-play';
import { useAutofocus } from '../composables/useAutofocus';

const { initialAuthor } = defineProps<{ initialAuthor: string }>();
const emit = defineEmits<{ confirm: [spec: NewPlaySpec]; cancel: [] }>();

const title   = shallowRef('');
const author  = shallowRef(initialAuthor);
const castRaw = shallowRef('');
const acts    = shallowRef(1);
const scenes  = shallowRef(1);
const attempted = shallowRef(false);
const invalid   = computed(() => attempted.value && !title.value.trim());

const titleInput = useAutofocus('titleInput');

function confirm(): void {
  const t = title.value.trim();
  if (!t) {
    attempted.value = true;
    titleInput.value?.focus();
    return;
  }
  emit('confirm', {
    title:  t,
    author: author.value.trim(),
    cast:   castRaw.value.split('\n').map(s => s.trim()).filter(Boolean),
    acts:   Math.max(0, Number(acts.value) || 0),
    scenes: Math.max(1, Number(scenes.value) || 1),
  });
}
</script>

<template>
  <h3>Nouvelle pièce de théâtre</h3>

  <p class="theatre-modal-label">Titre *</p>
  <input
    ref="titleInput"
    type="text"
    placeholder="Ex : Les silences"
    class="theatre-character-input theatre-filename-input theatre-input-full"
    :class="{ 'theatre-input-invalid': invalid }"
    v-model="title"
    @keydown.enter="confirm"
  />

  <p class="theatre-modal-label">Auteur</p>
  <input
    type="text"
    placeholder="Votre nom"
    class="theatre-character-input theatre-filename-input theatre-input-full"
    v-model="author"
  />

  <p class="theatre-modal-label">Personnages (un par ligne, description après une virgule)</p>
  <textarea class="theatre-textarea" placeholder="ALICE, sa sœur&#10;BOB, un voisin&#10;CHARLIE" v-model="castRaw" />

  <div class="theatre-init-grid">
    <div>
      <p class="theatre-modal-label">Actes (0 = sans acte)</p>
      <input type="number" class="theatre-number-input" min="0" max="10" v-model.number="acts" />
    </div>
    <div>
      <p class="theatre-modal-label">Scènes par acte</p>
      <input type="number" class="theatre-number-input" min="1" max="20" v-model.number="scenes" />
    </div>
  </div>

  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn"  @click="emit('cancel')">Annuler</button>
    <button class="theatre-confirm-btn" @click="confirm">Créer →</button>
  </div>
</template>
