<script setup lang="ts">
import { useLayoutDraft } from '../../composables/layout-draft';

const f = useLayoutDraft().fields('headingAlign', 'headingCaps', 'headingBold', 'sceneNewPage');
</script>

<template>
  <fieldset>
    <legend>Actes et scènes</legend>
    <label class="theatre-layout-field"><span>Titres</span>
      <select v-model="f.headingAlign">
        <option value="center">centrés</option>
        <option value="left">à gauche</option>
      </select>
    </label>
    <label class="theatre-option-label"><input type="checkbox" v-model="f.headingCaps" /> Scènes en capitales</label>
    <label class="theatre-option-label"><input type="checkbox" v-model="f.headingBold" /> Titres en gras</label>
    <label class="theatre-option-label"><input type="checkbox" v-model="f.sceneNewPage" /> Chaque scène sur une nouvelle page</label>
  </fieldset>
</template>
