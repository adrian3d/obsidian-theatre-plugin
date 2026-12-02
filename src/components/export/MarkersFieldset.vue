<script setup lang="ts">
import type { ExportFormat } from '../../exporters';
import { useLayoutDraft } from '../../composables/layout-draft';

defineProps<{ format: ExportFormat }>();

const f = useLayoutDraft().fields('numbering', 'notesColumn', 'runningHeads', 'runningTitle', 'pageNumber', 'pageNumberStyle');
</script>

<template>
  <fieldset>
    <legend>Repères</legend>
    <label class="theatre-layout-field"><span>Numérotation</span>
      <select v-model="f.numbering">
        <option value="none">aucune</option>
        <option value="verses">vers, tous les cinq</option>
        <option value="replies">répliques</option>
      </select>
    </label>
    <p v-if="format === 'epub'" class="theatre-layout-hint">En EPUB, le texte suit l’écran : ni colonne de notes, ni en-tête, ni numéro de page.</p>
    <template v-else>
      <label class="theatre-layout-field"><span>Colonne de notes (mm)</span>
        <input type="number" min="0" step="1" v-model.number="f.notesColumn" />
      </label>
      <p v-if="format === 'odt' && f.notesColumn > 0" class="theatre-layout-hint">En ODT, un filet sépare la colonne, sans lignes.</p>
      <label class="theatre-layout-field"><span>Acte et scène en cours</span>
        <select v-model="f.runningHeads">
          <option value="header">en-tête</option>
          <option value="footer">pied de page</option>
          <option value="none">nulle part</option>
        </select>
      </label>
      <label class="theatre-option-label" v-show="f.runningHeads !== 'none'">
        <input type="checkbox" v-model="f.runningTitle" /> Avec le titre de la pièce
      </label>
      <label class="theatre-layout-field"><span>Numéro de page</span>
        <select v-model="f.pageNumber">
          <option value="bottom-center">en bas, centré</option>
          <option value="bottom-right">en bas, à droite</option>
          <option value="top-right">en haut, à droite</option>
          <option value="none">aucun</option>
        </select>
      </label>
      <label class="theatre-layout-field" v-show="f.pageNumber !== 'none'"><span>Forme</span>
        <select v-model="f.pageNumberStyle">
          <option value="page">numéro seul</option>
          <option value="act-scene-page">acte-scène-page (1-2-7.)</option>
        </select>
      </label>
      <p v-if="format === 'odt' && f.pageNumberStyle === 'act-scene-page'" class="theatre-layout-hint">L’ODT affiche le numéro de page seul.</p>
    </template>
  </fieldset>
</template>
