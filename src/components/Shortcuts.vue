<script setup lang="ts">
import { computed } from 'vue';

export interface ShortcutCommand {
  name: string;
  /** Raccourcis de la commande, chacun en touches : `['Ctrl', 'Shift', 'R']`. */
  keys: string[][];
}

const { mod, commands } = defineProps<{ mod: string; commands: ShortcutCommand[] }>();
const emit = defineEmits<{ close: [] }>();

interface ShortcutEntry { keys: string[][]; label: string; }
interface ShortcutSection { title: string; entries: ShortcutEntry[]; }

const sections = computed<ShortcutSection[]>(() => [
  {
    title: 'Saisie des répliques',
    entries: [
      { keys: [['**']],              label: 'En début de ligne → personnages de la pièce, le suivant probable en tête' },
      { keys: [['Entrée']],          label: 'En fin de réplique ou de didascalie → réplique suivante' },
      { keys: [['Entrée']],          label: 'Sur un « ** » laissé vide → sortir des répliques' },
      { keys: [['Shift', 'Entrée']], label: 'En fin de réplique → ligne suivante de la même réplique (vers)' },
      { keys: [['*']],               label: 'En début de ligne → didascalies de la pièce et courantes' },
      { keys: [['*(']],              label: 'Dans une réplique → didascalies en ligne (« à part »…)' },
      { keys: [['"']],               label: 'Guillemets français « » (si activé dans les réglages)' },
      { keys: [['> [']],             label: 'Repère d’un rapport : personnages, flèche, rapports déjà employés' },
      { keys: [[mod, 'clic']],       label: 'Sur un nom de personnage → sa fiche (édition et lecture)' },
    ],
  },
  {
    title: `Commandes (palette : ${mod}+P)`,
    entries: commands.map(c => ({ keys: c.keys, label: c.name })),
  },
]);
</script>

<template>
  <h3>Raccourcis</h3>

  <template v-for="section in sections" :key="section.title">
    <h4 class="theatre-shortcuts-section">{{ section.title }}</h4>
    <table class="theatre-shortcuts-table">
      <tbody>
        <tr v-for="(entry, i) in section.entries" :key="i">
          <td class="theatre-shortcuts-keys">
            <template v-for="(combo, c) in entry.keys" :key="c">
              <span v-if="c > 0"> ou </span>
              <template v-for="(k, j) in combo" :key="j">
                <span v-if="j > 0">+</span><kbd class="theatre-kbd">{{ k }}</kbd>
              </template>
            </template>
          </td>
          <td class="theatre-shortcuts-label">{{ entry.label }}</td>
        </tr>
      </tbody>
    </table>
  </template>

  <button class="mod-cta theatre-shortcuts-close" @click="emit('close')">Fermer</button>
</template>
