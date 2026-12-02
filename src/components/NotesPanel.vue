<script setup lang="ts">
import { computed } from 'vue';
import type { NotesData } from '../notes-query';

const { data } = defineProps<{ data: NotesData | null }>();
const emit = defineEmits<{ refresh: []; openNote: [file: string, line: number] }>();

const KIND_LABELS: Record<string, string> = {
  comment:  'Note',
  note:     'Note',
  todo:     'À faire',
  question: 'Question',
  warning:  'Attention',
  idea:     'Idée',
  relation: 'Relation',
};

const heading = computed(() => {
  if (!data) return '📝';
  return `📝 ${data.title} — ${data.total} note${data.total > 1 ? 's' : ''}`;
});

function kindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}
</script>

<template>
  <div class="theatre-notes">
    <div class="theatre-reader-toolbar">
      <span class="theatre-reader-title">{{ heading }}</span>
      <button class="theatre-refresh-btn" @click="emit('refresh')">↻ Actualiser</button>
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
            <span class="theatre-note-kind">{{ kindLabel(note.kind) }}</span>
            <span class="theatre-note-text">{{ note.text }}</span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
