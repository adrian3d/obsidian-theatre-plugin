<script setup lang="ts">
import { computed } from 'vue';
import { PAGE_MM, type LayoutOptions } from '../layout';
import { previewHtml } from '../layout-html';

const { options, sceneCast, width } = defineProps<{ options: LayoutOptions; sceneCast: boolean; width: number }>();

// Chaque aperçu préfixe sa CSS par sa propre classe : plusieurs aperçus cohabitent dans la fenêtre.
const scope = `theatre-lp-${Math.random().toString(36).slice(2, 9)}`;
// v-html sans risque : l'extrait est un texte fixe du plugin, échappé par previewHtml().
const html  = computed(() => previewHtml(options, `.${scope}`, sceneCast));
// 96 px par pouce : la page est dessinée à sa taille réelle, puis réduite.
const zoom  = computed(() => width / (PAGE_MM[options.pageSize][0] * 96 / 25.4));
</script>

<template>
  <div :class="['theatre-layout-preview', scope]" :style="{ zoom }" v-html="html"></div>
</template>
