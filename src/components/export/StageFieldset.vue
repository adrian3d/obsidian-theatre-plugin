<script setup lang="ts">
import { useLayoutDraft } from '../../composables/layout-draft';

const f = useLayoutDraft().fields('stageAlign', 'stageIndent', 'stageParens', 'stageSmall');
</script>

<template>
  <fieldset>
    <legend>Didascalies</legend>
    <label class="theatre-layout-field"><span>Alignement</span>
      <select v-model="f.stageAlign">
        <option value="center">centrées</option>
        <option value="left">à gauche</option>
        <option value="justify">justifiées</option>
      </select>
    </label>
    <label class="theatre-layout-field"><span>Retrait (mm)</span>
      <input type="number" min="0" step="1" v-model.number="f.stageIndent" />
    </label>
    <label class="theatre-option-label"><input type="checkbox" v-model="f.stageParens" /> Entre parenthèses</label>
    <label class="theatre-option-label"><input type="checkbox" v-model="f.stageSmall" /> Plus petites, en gris</label>
  </fieldset>
</template>
