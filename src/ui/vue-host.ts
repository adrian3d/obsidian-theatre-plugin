import { createApp, h, type Component } from 'vue';

export interface VueHost {
  unmount(): void;
}

/**
 * Rend un composant Vue dans un élément d'Obsidian. `props` est relu à chaque rendu : une ref lue dedans
 * met le composant à jour, ce qui garde les données dans la coquille et le composant en simple affichage.
 */
export function mountVue(el: HTMLElement, component: Component, props: () => Record<string, unknown>): VueHost {
  const app = createApp({ render: () => h(component, props()) });
  app.mount(el);
  return {
    unmount() {
      app.unmount();
      el.empty();
    },
  };
}
