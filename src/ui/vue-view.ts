import { ItemView } from 'obsidian';
import type { Component } from 'vue';
import { mountVue, type VueHost } from './vue-host';

/** Vue d'Obsidian dont le contenu est un composant Vue, démonté à la fermeture. */
export abstract class VueView extends ItemView {
  private vueHost: VueHost | null = null;

  protected show(component: Component, props: () => Record<string, unknown>): void {
    this.vueHost?.unmount();
    this.vueHost = mountVue(this.contentEl, component, props);
  }

  async onClose(): Promise<void> {
    this.vueHost?.unmount();
    this.vueHost = null;
  }
}
