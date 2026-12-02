import { computed, shallowRef } from 'vue';
import { LAYOUT_PRESETS, removeLayout, saveLayout, savedPresets, type SavedLayout } from '../layout';

/** Modèles de l'utilisateur : `persist` reçoit la liste à chaque changement, pour l'enregistrer aussitôt. */
export function useSavedLayouts(initial: SavedLayout[], persist: (saved: SavedLayout[]) => void) {
  const saved   = shallowRef<SavedLayout[]>([...initial]);
  const presets = computed(() => [...LAYOUT_PRESETS, ...savedPresets(saved.value)]);

  function update(next: SavedLayout[]): void {
    saved.value = next;
    persist(next);
  }

  return {
    saved:   computed(() => saved.value),
    presets,
    save:    (entry: SavedLayout) => update(saveLayout(saved.value, entry)),
    forget:  (name: string) => update(removeLayout(saved.value, name)),
  };
}
