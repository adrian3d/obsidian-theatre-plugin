<script setup lang="ts">
import type { ExportOptions } from '../../script';

defineProps<{ hasCast: boolean }>();
const characterList = defineModel<boolean>('characterList', { required: true });
const order         = defineModel<ExportOptions['characterListOrder']>('order', { required: true });
const sceneCast     = defineModel<boolean>('sceneCast', { required: true });
const typography    = defineModel<boolean>('typography', { required: true });
</script>

<template>
  <p class="theatre-modal-label">Contenu :</p>
  <div class="theatre-options-section">
    <label class="theatre-option-label">
      <input type="checkbox" v-model="characterList" />
      Inclure la liste des personnages après le titre
    </label>

    <div class="theatre-option-sub" v-show="characterList">
      <label v-if="hasCast" class="theatre-option-label">
        <input type="radio" value="cast" v-model="order" />
        Ordre de la distribution (avec les descriptions)
      </label>
      <label class="theatre-option-label">
        <input type="radio" value="appearance" v-model="order" />
        Ordre d'apparition
      </label>
      <label class="theatre-option-label">
        <input type="radio" value="lines" v-model="order" />
        Par nombre de répliques (décroissant)
      </label>
    </div>

    <label class="theatre-option-label">
      <input type="checkbox" v-model="sceneCast" />
      Personnages présents au début de chaque scène
    </label>

    <label class="theatre-option-label">
      <input type="checkbox" v-model="typography" />
      Typographie française (« », espaces insécables, …, apostrophes courbes)
    </label>
  </div>
</template>
