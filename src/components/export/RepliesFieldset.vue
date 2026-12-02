<script setup lang="ts">
import { useLayoutDraft } from '../../composables/layout-draft';

const f = useLayoutDraft().fields('namePosition', 'nameCase', 'nameBold', 'dialogueIndent', 'dialogueRightIndent', 'openingAside');
</script>

<template>
  <fieldset>
    <legend>Répliques</legend>
    <label class="theatre-layout-field"><span>Nom</span>
      <select v-model="f.namePosition">
        <option value="indented">au-dessus, en retrait</option>
        <option value="center">au-dessus, centré</option>
        <option value="left">au-dessus, à gauche</option>
        <option value="inline">en tête de la réplique</option>
      </select>
    </label>
    <label class="theatre-layout-field"><span>Nom en</span>
      <select v-model="f.nameCase">
        <option value="caps">capitales</option>
        <option value="small-caps">petites capitales</option>
      </select>
    </label>
    <label class="theatre-option-label"><input type="checkbox" v-model="f.nameBold" /> Nom en gras</label>
    <div class="theatre-layout-field"><span>Retrait du texte (mm)</span>
      <span class="theatre-layout-quad">
        <label>gauche <input type="number" min="0" step="1" v-model.number="f.dialogueIndent" /></label>
        <label>droite <input type="number" min="0" step="1" v-model.number="f.dialogueRightIndent" /></label>
      </span>
    </div>
    <label class="theatre-layout-field"><span>Didascalie d’ouverture</span>
      <select v-model="f.openingAside">
        <option value="keep">dans la réplique</option>
        <option value="with-name">accolée au nom</option>
        <option value="own-line">sur sa ligne, sous le nom</option>
      </select>
    </label>
  </fieldset>
</template>
