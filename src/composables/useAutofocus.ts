import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue';

/** Obsidian donne le focus à la modale juste après l'avoir ouverte : on le reprend un peu plus tard. */
const MODAL_FOCUS_DELAY = 50;

export function useAutofocus(refName: string, options: { select?: boolean } = {}) {
  const input = useTemplateRef<HTMLInputElement>(refName);
  let timer: ReturnType<typeof setTimeout> | undefined;

  onMounted(() => {
    timer = setTimeout(() => {
      input.value?.focus();
      if (options.select) input.value?.select();
    }, MODAL_FOCUS_DELAY);
  });
  onBeforeUnmount(() => clearTimeout(timer));

  return input;
}
