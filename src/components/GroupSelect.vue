<script setup lang="ts">
import { ALL_GROUPS, filterKey, groupLabel, type GroupBlock } from '../groups';

const { blocks, all } = defineProps<{ blocks: GroupBlock<unknown>[]; all: string }>();
const filter = defineModel<string>({ required: true });
</script>

<template>
  <select v-model="filter" class="dropdown">
    <option :value="ALL_GROUPS">{{ all }}</option>
    <option v-for="b in blocks" :key="filterKey(b.group)" :value="filterKey(b.group)">{{ groupLabel(b.group) }}</option>
  </select>
</template>
