<script setup lang="ts">
import type { ActorCell } from '../casting';
import type { CastingData } from '../casting-query';
import { plural } from '../plural';

const { data } = defineProps<{ data: CastingData }>();
const emit = defineEmits<{ openScene: [index: number] }>();

const ISSUE_CLASS = { together: 'theatre-casting-together', 'quick-change': 'theatre-casting-change', mention: 'theatre-casting-mention' } as const;

function cellText(cell: ActorCell): string {
  return cell.replies ? String(cell.replies) : cell.roles.length ? 'muet' : '';
}

function cellTitle(actor: string, scene: string, cell: ActorCell): string {
  if (!cell.roles.length) return `${actor} — ${scene} : absent`;
  return `${actor} — ${scene} : ${cell.roles.join(', ')} (${plural(cell.replies, 'réplique')})`;
}
</script>

<template>
  <div class="theatre-presence-scroll">
    <table class="theatre-presence-table theatre-casting-grid">
      <thead>
        <tr v-if="data.acts.length">
          <th></th>
          <th v-for="(act, i) in data.acts" :key="i" :colspan="act.span" class="theatre-presence-act">{{ act.title }}</th>
        </tr>
        <tr>
          <th class="theatre-presence-corner">Comédien</th>
          <th
            v-for="(scene, i) in data.scenes"
            :key="i"
            class="theatre-presence-scene"
            :title="scene.title"
            @click="emit('openScene', i)"
          >
            <button
              type="button"
              class="theatre-action-button"
              :aria-label="`Ouvrir la scène ${scene.title}`"
            >{{ scene.short }}</button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="actor in data.actors" :key="actor.name">
          <th class="theatre-presence-name">{{ actor.name }}</th>
          <td
            v-for="(cell, i) in actor.cells"
            :key="i"
            class="theatre-presence-cell"
            :class="[cell.issue ? ISSUE_CLASS[cell.issue] : '', { 'theatre-presence-empty': !cell.roles.length, 'theatre-casting-silent': !cell.replies && cell.roles.length > 0 }]"
            :style="{ '--presence': cell.replies ? '0.35' : '0' }"
            :title="cellTitle(actor.name, data.scenes[i].title, cell)"
            @click="emit('openScene', i)"
          >
            <button
              type="button"
              class="theatre-action-button"
              :aria-label="cellTitle(actor.name, data.scenes[i].title, cell)"
            >{{ cellText(cell) }}</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
