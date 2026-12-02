import { Modal } from 'obsidian';
import type { Component } from 'vue';
import { mountVue, type VueHost } from './vue-host';
import { notifyFailure } from './notify';

/** Modale d'Obsidian dont le contenu est un composant Vue, démonté à la fermeture. */
export abstract class VueModal extends Modal {
  private vueHost: VueHost | null = null;

  protected abstract component(): Component;
  protected abstract props(): Record<string, unknown>;

  onOpen(): void {
    this.vueHost = mountVue(this.contentEl, this.component(), () => this.props());
  }

  onClose(): void {
    this.vueHost?.unmount();
    this.vueHost = null;
  }

  /** Une erreur est signalée (« action impossible : … ») et la modale fermée, au lieu de rester bloquée ouverte. */
  protected async closeAfter(action: string, run: () => Promise<void>): Promise<void> {
    try {
      await run();
    } catch (e) {
      notifyFailure(action, e);
    } finally {
      this.close();
    }
  }
}
