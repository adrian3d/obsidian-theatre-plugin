<script setup lang="ts">
import { computed, ref, nextTick, onMounted, useTemplateRef } from 'vue';
import type { StructureNode } from '../structure';

const props = defineProps<{
  nodes: StructureNode[];
  activeId: string | null;
  message: string | null;
}>();

const emit = defineEmits<{
  openScene: [node: StructureNode];
}>();

const rootEl = useTemplateRef<HTMLElement>('root');

/** Index de l'élément sélectionné au clavier. */
const selectedIndex = ref(0);
/** Actes repliés (ids). */
const collapsed = ref<Set<string>>(new Set());
/** Éléments aplatis pour la navigation clavier. */
const flatItems = computed(() => {
  const items: { node: StructureNode; depth: number }[] = [];
  function walk(nodes: StructureNode[], depth: number) {
    for (const node of nodes) {
      items.push({ node, depth });
      if (node.isAct && !collapsed.value.has(node.id)) walk(node.children, depth + 1);
    }
  }
  walk(props.nodes, 0);
  return items;
});

/** Index de la scène active dans la liste aplatie. */
const activeFlatIndex = computed(() => {
  return flatItems.value.findIndex(item => item.node.id === props.activeId);
});

function toggleAct(id: string) {
  const next = new Set(collapsed.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  collapsed.value = next;
}

function selectIndex(index: number) {
  const items = flatItems.value;
  if (items.length === 0) return;
  selectedIndex.value = Math.max(0, Math.min(index, items.length - 1));
  nextTick(() => {
    const el = document.querySelector(`[data-structure-index="${selectedIndex.value}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  });
}

function moveSelection(delta: number) {
  selectIndex(selectedIndex.value + delta);
}

function onKeydown(event: KeyboardEvent) {
  switch (event.key) {
    case 'ArrowUp':
      event.preventDefault();
      moveSelection(-1);
      break;
    case 'ArrowDown':
      event.preventDefault();
      moveSelection(1);
      break;
    case 'ArrowRight': {
      event.preventDefault();
      const item = flatItems.value[selectedIndex.value];
      if (item?.node.isAct && collapsed.value.has(item.node.id)) toggleAct(item.node.id);
      break;
    }
    case 'ArrowLeft': {
      event.preventDefault();
      const item = flatItems.value[selectedIndex.value];
      if (item?.node.isAct && !collapsed.value.has(item.node.id)) toggleAct(item.node.id);
      break;
    }
    case 'Enter': {
      event.preventDefault();
      const item = flatItems.value[selectedIndex.value];
      if (item && !item.node.isAct) emit('openScene', item.node);
      break;
    }
    case 'Home':
      event.preventDefault();
      selectIndex(0);
      break;
    case 'End':
      event.preventDefault();
      selectIndex(flatItems.value.length - 1);
      break;
    case 'Escape':
      event.preventDefault();
      // La vue gère la fermeture.
      break;
  }
}

function onItemClick(node: StructureNode) {
  if (node.isAct) {
    toggleAct(node.id);
  } else {
    emit('openScene', node);
  }
}

/** Place le focus sur le panneau et sélectionne la scène active quand il s'ouvre. */
onMounted(() => {
  rootEl.value?.focus();
  if (activeFlatIndex.value >= 0) selectIndex(activeFlatIndex.value);
});

defineExpose({ selectIndex, moveSelection });
</script>

<template>
  <div ref="root" class="theatre-structure" @keydown="onKeydown" tabindex="0">
    <p v-if="message" class="theatre-no-data">{{ message }}</p>
    <ul v-else class="theatre-structure-tree" role="tree">
      <template v-for="(item, index) in flatItems" :key="item.node.id">
        <li
          class="theatre-structure-item"
          :class="{
            'is-act': item.node.isAct,
            'is-scene': !item.node.isAct,
            'is-active': item.node.id === activeId,
            'is-selected': index === selectedIndex,
          }"
          :style="{ paddingLeft: `${item.depth * 1.2}em` }"
          :data-structure-index="index"
          role="treeitem"
          :aria-expanded="item.node.isAct ? !collapsed.has(item.node.id) : undefined"
          :aria-selected="index === selectedIndex"
          @click="onItemClick(item.node)"
        >
          <span v-if="item.node.isAct" class="theatre-structure-toggle">
            {{ collapsed.has(item.node.id) ? '▸' : '▾' }}
          </span>
          <span v-else class="theatre-structure-bullet">•</span>
          <span class="theatre-structure-label">{{ item.node.label }}</span>
        </li>
      </template>
    </ul>
  </div>
</template>
