<script setup lang="ts">
import { computed } from 'vue';
import type { NotesData } from '../notes-query';
import { plural } from '../plural';
import { noteTypeLabel } from '../note-input';

const { data } = defineProps<{ data: NotesData | null }>();
const emit = defineEmits<{ refresh: []; openNote: [file: string, line: number] }>();

const heading = computed(() => {
  if (!data) return '';
  return `${data.title} — ${plural(data.total, 'note')}`;
});

function kindLabel(kind: string): string {
  if (kind === 'comment') return 'Note';
  if (kind === 'rapport') return 'Rapport';
  return noteTypeLabel(kind);
}
</script>

<template>
  <div class="theatre-notes">
    <div class="theatre-toolbar">
      <span class="theatre-toolbar-title">{{ heading }}</span>
      <button class="theatre-toolbar-btn" @click="emit('refresh')">↻ Actualiser</button>
    </div>

    <p v-if="data?.message" class="theatre-no-data">{{ data.message }}</p>

    <template v-else-if="data">
      <section v-for="group in data.groups" :key="`${group.file}:${group.label}`" class="theatre-notes-group">
        <h4>{{ group.label }}</h4>
        <ul>
          <li
            v-for="note in group.notes"
            :key="note.line"
            class="theatre-note"
            :data-kind="note.kind"
            @click="emit('openNote', group.file, note.line)"
          >
            <button
              type="button"
              class="theatre-action-button theatre-note-button"
            >
              <span class="theatre-note-kind">{{ kindLabel(note.kind) }}</span>
              <span class="theatre-note-text">{{ note.text }}</span>
            </button>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
