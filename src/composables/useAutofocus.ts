import { onMounted, useTemplateRef } from 'vue';

/** Déclare le champ initial d’une modale Vue ; la coquille VueModal applique le focus. */
export function useAutofocus(refName: string, options: { select?: boolean } = {}) {
  const input = useTemplateRef<HTMLElement>(refName);

  onMounted(() => {
    input.value?.setAttribute('data-modal-autofocus', '');
    if (options.select) input.value?.setAttribute('data-modal-select', '');
  });

  return input;
}
