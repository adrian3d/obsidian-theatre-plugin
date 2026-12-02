import { shallowRef, watch, type Ref } from 'vue';
import { ALL_GROUPS, filterKey, type GroupBlock } from '../groups';

/** Filtre de groupe d'une vue ; un groupe disparu (fiche modifiée, puis « Actualiser ») ramène à tous les groupes. */
export function useGroupFilter(blocks: Readonly<Ref<GroupBlock<unknown>[]>>): Ref<string> {
  const filter = shallowRef(ALL_GROUPS);
  watch(blocks, value => {
    if (filter.value !== ALL_GROUPS && !value.some(b => filterKey(b.group) === filter.value)) filter.value = ALL_GROUPS;
  });
  return filter;
}
