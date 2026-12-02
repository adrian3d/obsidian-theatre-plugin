<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ mod: string }>();
const emit = defineEmits<{ close: [] }>();

interface ShortcutEntry { keys: string[]; label: string; }
interface ShortcutSection { title: string; entries: ShortcutEntry[]; }

const sections = computed<ShortcutSection[]>(() => [
  {
    title: 'Raccourcis clavier',
    entries: [
      { keys: [props.mod, 'Shift', 'R'], label: 'Insérer une réplique (palette de personnages)' },
      { keys: [props.mod, 'Shift', 'D'], label: 'Insérer / encadrer une didascalie' },
      { keys: [props.mod, 'clic'],       label: 'Sur un nom de personnage → sa fiche (édition et lecture)' },
    ],
  },
  {
    title: 'Saisie des répliques',
    entries: [
      { keys: ['**'],              label: 'En début de ligne → personnages de la pièce, le suivant probable en tête' },
      { keys: ['Entrée'],          label: 'En fin de réplique ou de didascalie → réplique suivante' },
      { keys: ['Entrée'],          label: 'Sur un « ** » laissé vide → sortir des répliques' },
      { keys: ['Shift', 'Entrée'], label: 'En fin de réplique → ligne suivante de la même réplique (vers)' },
      { keys: ['*'],               label: 'En début de ligne → didascalies de la pièce et courantes' },
      { keys: ['*('],              label: 'Dans une réplique → didascalies en ligne (« à part »…)' },
      { keys: ['"'],               label: 'Guillemets français « » (si activé dans les réglages)' },
      { keys: ['> ['],             label: 'Repère de relation : personnages, flèche, rapports déjà employés' },
    ],
  },
  {
    title: `Palette de commandes (${props.mod}+P)`,
    entries: [
      { keys: ['nouvelle pièce'],    label: 'Initialiser une nouvelle pièce' },
      { keys: ['nouvelle scène'],    label: 'Ajouter une scène dans le dossier courant' },
      { keys: ['insérer une scène'], label: 'Insérer une scène numérotée au curseur' },
      { keys: ['renuméroter'],       label: 'Renuméroter actes et scènes' },
      { keys: ['scène suivante'],    label: 'Aller à la scène suivante (ou précédente)' },
      { keys: ['aller à la scène'],  label: 'Choisir une scène de la pièce' },
      { keys: ['relire'],            label: 'Relire la pièce entière d’un seul tenant' },
      { keys: ['renommer'],          label: 'Renommer un personnage dans toute la pièce' },
      { keys: ['fiche'],             label: 'Ouvrir la fiche d’un personnage' },
      { keys: ['compléter'],         label: 'Créer les fiches personnages manquantes, compléter les anciennes' },
      { keys: ['panneau'],           label: 'Panneau du personnage qui parle sous le curseur' },
      { keys: ['évolution'],         label: 'Marquer au curseur une évolution de relation (> [!relation])' },
      { keys: ['lien'],              label: 'Lien entre personnages (parenté…), écrit dans les deux fiches' },
      { keys: ['matrice'],           label: 'Matrice des relations, au fil de la pièce' },
      { keys: ['carte'],             label: 'Carte des relations dans Canvas' },
      { keys: ['relations'],         label: 'Page des relations du carnet' },
      { keys: ['distribution'],      label: 'Distribution de la pièce dans Bases' },
      { keys: ['arbre'],             label: 'Arbre généalogique, dessiné par Breadcrumbs' },
      { keys: ['cohérence'],         label: 'Parenté, liens, rapports et présence : ce qui cloche' },
      { keys: ['présence'],          label: 'Tableau de présence : scènes × personnages' },
      { keys: ['version'],           label: 'Enregistrer une version, ou comparer avec une version' },
      { keys: ['note'],              label: 'Insérer une note, jamais exportée (%% … %%)' },
      { keys: ['notes de la pièce'], label: 'Retrouver toutes les notes et choses à faire' },
      { keys: ['nouvelle fiche'],    label: 'Fiche de personnage, de lieu, d’accessoire, de thème…' },
      { keys: ['carnet'],            label: 'Page d’accueil des fiches de travail de la pièce' },
      { keys: ['mettre à jour'],     label: 'Régénérer le carnet, la page et la carte des relations' },
      { keys: ['statistiques'],      label: 'Répliques par personnage et objectif d’écriture' },
      { keys: ['découper'],          label: 'Découper la pièce en dossiers / fichiers' },
      { keys: ['exporter'],          label: 'Exporter la pièce en .odt ou en .pdf' },
      { keys: ['rôle'],              label: 'Texte d’un rôle, avec ses répliques d’appel, pour le comédien' },
      { keys: ['raccourcis'],        label: 'Afficher cette fenêtre' },
    ],
  },
]);
</script>

<template>
  <h3>🎭 Raccourcis Théâtre Writer</h3>

  <template v-for="section in sections" :key="section.title">
    <h4 class="theatre-shortcuts-section">{{ section.title }}</h4>
    <table class="theatre-shortcuts-table">
      <tbody>
        <tr v-for="(entry, i) in section.entries" :key="i">
          <td class="theatre-shortcuts-keys">
            <template v-for="(k, j) in entry.keys" :key="j">
              <span v-if="j > 0">+</span><kbd class="theatre-kbd">{{ k }}</kbd>
            </template>
          </td>
          <td class="theatre-shortcuts-label">{{ entry.label }}</td>
        </tr>
      </tbody>
    </table>
  </template>

  <button class="theatre-confirm-btn theatre-shortcuts-close" @click="emit('close')">Fermer</button>
</template>
