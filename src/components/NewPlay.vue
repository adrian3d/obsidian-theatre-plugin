<script setup lang="ts">
import { ref, onMounted } from 'vue';

const props = defineProps<{
  initialAuthor: string;
  onConfirm: (title: string, author: string, cast: string[], nbActs: number, nbScenes: number) => void | Promise<void>;
  onCancel: () => void;
}>();

const title    = ref('');
const author   = ref(props.initialAuthor);
const castRaw  = ref('');
const nbActs   = ref(1);
const nbScenes = ref(1);
const invalid  = ref(false);

const titleEl = ref<HTMLInputElement | null>(null);

async function go(): Promise<void> {
  const t = title.value.trim();
  if (!t) { invalid.value = true; titleEl.value?.focus(); return; }
  const cast = castRaw.value.split('\n').map(s => s.trim()).filter(Boolean);
  await props.onConfirm(t, author.value.trim(), cast,
    Math.max(0, Number(nbActs.value) || 0),
    Math.max(1, Number(nbScenes.value) || 1));
}

onMounted(() => setTimeout(() => titleEl.value?.focus(), 50));
</script>

<template>
  <h3>Nouvelle pièce de théâtre</h3>

  <p class="theatre-modal-label">Titre *</p>
  <input
    ref="titleEl"
    type="text"
    placeholder="Ex : Les silences"
    class="theatre-character-input theatre-filename-input"
    style="width:100%;box-sizing:border-box"
    :style="invalid ? 'border-color:var(--color-red)' : ''"
    v-model="title"
    @keydown.enter="go"
  />

  <p class="theatre-modal-label">Auteur</p>
  <input
    type="text"
    placeholder="Votre nom"
    class="theatre-character-input theatre-filename-input"
    style="width:100%;box-sizing:border-box"
    v-model="author"
  />

  <p class="theatre-modal-label">Personnages (un par ligne, description après une virgule)</p>
  <textarea class="theatre-textarea" placeholder="ALICE, sa sœur&#10;BOB, un voisin&#10;CHARLIE" v-model="castRaw" />

  <div class="theatre-init-grid">
    <div>
      <p class="theatre-modal-label">Actes (0 = sans acte)</p>
      <input type="number" class="theatre-number-input" min="0" max="10" v-model.number="nbActs" />
    </div>
    <div>
      <p class="theatre-modal-label">Scènes par acte</p>
      <input type="number" class="theatre-number-input" min="1" max="20" v-model.number="nbScenes" />
    </div>
  </div>

  <div class="theatre-btn-row">
    <button class="theatre-cancel-btn"  @click="onCancel">Annuler</button>
    <button class="theatre-confirm-btn" @click="go">Créer →</button>
  </div>
</template>
