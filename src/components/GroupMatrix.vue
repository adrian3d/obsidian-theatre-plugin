<script setup lang="ts">
import { sharedCounts, sharedText, type GroupCell } from '../relation-matrix';

const { groups, cells } = defineProps<{ groups: string[]; cells: GroupCell[][] }>();

/** Au-delà, la case se lit mal : le reste est dans l'infobulle. */
const SHOWN_NATURES = 3;

function cellTitle(from: string, to: string, cell: GroupCell): string {
  const rapports = cell.rapports.length
    ? cell.rapports.map(r => `${r.from} ${r.mutual ? '↔' : '→'} ${r.to} : ${r.nature}`).join('\n')
    : `${from} → ${to} : aucun rapport noté`;
  return `${rapports}\n${sharedText(cell.shared, cell.exchanged)}`;
}
</script>

<template>
  <table class="theatre-matrix-table theatre-group-matrix">
    <thead>
      <tr>
        <th class="theatre-presence-corner">De ↓ vers →</th>
        <th v-for="group in groups" :key="group" class="theatre-group-matrix-head">{{ group }}</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(row, i) in cells" :key="groups[i]">
        <th class="theatre-group-matrix-head">{{ groups[i] }}</th>
        <td
          v-for="(cell, j) in row"
          :key="groups[j]"
          class="theatre-matrix-cell"
          :class="{ 'theatre-matrix-empty': !cell.rapports.length && !cell.shared, 'theatre-matrix-self': i === j }"
          :title="cellTitle(groups[i], groups[j], cell)"
        >
          <span v-for="n in cell.natures.slice(0, SHOWN_NATURES)" :key="n.nature" class="theatre-group-nature">
            {{ n.nature }}<template v-if="n.count > 1"> ×{{ n.count }}</template>
          </span>
          <span v-if="cell.shared" class="theatre-matrix-counts">{{ sharedCounts(cell.shared, cell.exchanged) }}</span>
        </td>
      </tr>
    </tbody>
  </table>
</template>
