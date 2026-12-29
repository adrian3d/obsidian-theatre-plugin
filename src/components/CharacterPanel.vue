<script setup lang="ts">
import { computed } from 'vue';
import type { CharacterCard } from '../character-card';
import type { RapportStep } from '../relations';
import { plural } from '../plural';

const { card, message } = defineProps<{
  card:    CharacterCard | null;
  message: string | null;
}>();
const emit = defineEmits<{
  openSheet:     [name: string];
  openCharacter: [name: string];
  openStep:      [file: string, line: number | null];
  openReply:     [order: number, line: number];
}>();

const stats = computed(() => card && `${plural(card.replies, 'réplique')} · ${plural(card.present, 'scène')} sur ${card.sceneCount}`);
const moment = computed(() => (card?.scene ? 'Rapports dans cette scène' : 'Rapports au lever du rideau'));
const hue = computed(() => (card?.hue != null ? { '--theatre-hue': String(card.hue) } : {}));

const stepTitle = (step: RapportStep) => step.sceneTitle + (step.note ? ` — ${step.note}` : '');
</script>

<template>
  <div class="theatre-panel">
    <p v-if="!card" class="theatre-no-data">{{ message ?? 'Placez le curseur dans une réplique.' }}</p>

    <template v-else>
      <div class="theatre-panel-head">
        <h3 class="theatre-panel-name" :class="{ 'theatre-colored': card.hue !== null }" :style="hue">{{ card.name }}</h3>
        <button type="button" class="theatre-panel-sheet" @click="emit('openSheet', card.name)">
          {{ card.sheet ? 'Ouvrir la fiche' : 'Créer la fiche' }}
        </button>
      </div>
      <p v-if="card.description" class="theatre-panel-description">{{ card.description }}</p>
      <p v-if="card.properties.length" class="theatre-panel-properties">
        <span v-for="p in card.properties" :key="p.label"><span class="theatre-sheet-label">{{ p.label }}</span>{{ p.value }}</span>
      </p>
      <p class="theatre-panel-stats">{{ stats }}</p>

      <p v-for="link in card.links" :key="link.kind" class="theatre-sheet-links">
        <span class="theatre-sheet-label">{{ link.label }}</span>
        <button
          v-for="name in link.names"
          :key="name"
          type="button"
          class="theatre-sheet-partner"
          @click="emit('openCharacter', name)"
        >{{ name }}</button>
      </p>

      <section v-if="card.rapports.length" class="theatre-panel-section">
        <h4 :title="card.scene ?? ''">{{ moment }}</h4>
        <div v-for="r in card.rapports" :key="r.partner" class="theatre-sheet-rapport">
          <button type="button" class="theatre-sheet-rapport-partner" @click="emit('openCharacter', r.partner)">{{ r.partner }}</button>
          <button
            v-if="r.toward"
            type="button"
            class="theatre-sheet-step"
            :title="stepTitle(r.toward)"
            @click="emit('openStep', r.toward.file, r.toward.line)"
          >{{ r.toward.mutual ? '↔' : '→' }} {{ r.toward.nature }}</button>
          <button
            v-if="r.from"
            type="button"
            class="theatre-sheet-step"
            :title="stepTitle(r.from)"
            @click="emit('openStep', r.from.file, r.from.line)"
          >← {{ r.from.nature }}</button>
        </div>
      </section>

      <section v-if="card.recent.length" class="theatre-panel-section">
        <h4>Ses répliques précédentes</h4>
        <blockquote
          v-for="reply in card.recent"
          :key="`${reply.order}:${reply.line}`"
          class="theatre-panel-reply"
          @click="emit('openReply', reply.order, reply.line)"
        >
          <button
            type="button"
            class="theatre-action-button theatre-panel-reply-button"
          >
            <span class="theatre-panel-reply-scene">{{ reply.scene }}</span>
            <span v-for="(l, i) in reply.lines" :key="i" class="theatre-panel-reply-line">{{ l }}</span>
          </button>
        </blockquote>
      </section>
    </template>
  </div>
</template>
