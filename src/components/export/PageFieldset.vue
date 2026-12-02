<script setup lang="ts">
import type { ExportFormat } from '../../exporters';
import { useLayoutDraft } from '../../composables/layout-draft';

defineProps<{ format: ExportFormat }>();

const f = useLayoutDraft().fields(
  'pageSize', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight',
  'font', 'fontSize', 'lineHeight', 'justify', 'paragraphIndent',
);
</script>

<template>
  <fieldset>
    <legend>Page</legend>
    <p v-if="format === 'epub'" class="theatre-layout-hint">En EPUB, la liseuse règle la page, les marges et la taille du texte.</p>
    <label v-if="format !== 'epub'" class="theatre-layout-field"><span>Format</span>
      <select v-model="f.pageSize">
        <option value="A4">A4</option>
        <option value="A5">A5 (livre)</option>
        <option value="Letter">Lettre US</option>
      </select>
    </label>
    <div v-if="format !== 'epub'" class="theatre-layout-field"><span>Marges (mm)</span>
      <span class="theatre-layout-quad">
        <label>haut <input type="number" min="0" step="0.5" v-model.number="f.marginTop" /></label>
        <label>bas <input type="number" min="0" step="0.5" v-model.number="f.marginBottom" /></label>
        <label>gauche <input type="number" min="0" step="0.5" v-model.number="f.marginLeft" /></label>
        <label>droite <input type="number" min="0" step="0.5" v-model.number="f.marginRight" /></label>
      </span>
    </div>
    <label class="theatre-layout-field"><span>Police</span>
      <select v-model="f.font">
        <option value="serif">À empattements (Times)</option>
        <option value="sans">Sans empattements (Arial)</option>
        <option value="mono">Machine à écrire (Courier)</option>
      </select>
    </label>
    <label v-if="format !== 'epub'" class="theatre-layout-field"><span>Taille (pt)</span>
      <input type="number" min="6" max="24" step="0.5" v-model.number="f.fontSize" />
    </label>
    <label class="theatre-layout-field"><span>Interligne</span>
      <input type="number" min="1" max="3" step="0.05" v-model.number="f.lineHeight" />
    </label>
    <label class="theatre-option-label"><input type="checkbox" v-model="f.justify" /> Texte justifié</label>
    <label class="theatre-layout-field"><span>Alinéa (mm)</span>
      <input type="number" min="0" step="1" v-model.number="f.paragraphIndent" />
    </label>
  </fieldset>
</template>
