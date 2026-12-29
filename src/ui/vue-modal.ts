import { Modal } from 'obsidian';
import type { Component } from 'vue';
import { mountVue, type VueHost } from './vue-host';
import { notifyFailure } from './notify';

const MODAL_FOCUS_DELAY = 50;
const NATIVE_ENTER_SELECTOR = [
  'button',
  'select',
  'textarea',
  'a',
  'summary',
  'input[type="button"]',
  'input[type="submit"]',
  'input[type="reset"]',
  '[contenteditable="true"]',
  '[role="button"]',
  '[data-modal-enter="native"]',
].join(',');

/** Champ déclaré, puis premier champ du formulaire, puis action sûre ou premier bouton. */
function initialFocus(root: HTMLElement): HTMLElement | null {
  const explicit = root.querySelector<HTMLElement>('[data-modal-autofocus]:not([disabled])');
  if (explicit) return explicit;
  const field = root.querySelector<HTMLElement>(
    'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])',
  );
  if (field) return field;
  return root.querySelector<HTMLElement>('.theatre-cancel-btn:not([disabled])')
    ?? root.querySelector<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
}

/** Les contrôles natifs gardent leurs touches ; les autres champs valident la modale. */
function keepsNativeEnter(target: HTMLElement): boolean {
  return target.closest(NATIVE_ENTER_SELECTOR) !== null;
}

/** Modale d'Obsidian dont le contenu est un composant Vue, démonté à la fermeture. */
export abstract class VueModal extends Modal {
  private vueHost: VueHost | null = null;
  private previousFocus: HTMLElement | null = null;
  private focusTimer: ReturnType<typeof setTimeout> | undefined;

  protected abstract component(): Component;
  protected abstract props(): Record<string, unknown>;

  /** Point d'extension pour une annulation qui aurait des effets au-delà de la fermeture. */
  protected cancel(): void {
    this.close();
  }

  private readonly onKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.cancel();
      return;
    }
    if (event.key !== 'Enter' || event.isComposing || event.defaultPrevented
      || event.altKey || event.ctrlKey || event.metaKey) return;

    const target = event.target as HTMLElement | null;
    if (!target || !this.contentEl.contains(target) || keepsNativeEnter(target)) return;
    const confirm = this.contentEl.querySelector<HTMLButtonElement>('.theatre-confirm-btn');
    if (!confirm || confirm.disabled) return;

    // Capture : une seule validation, même si le composant a aussi son propre gestionnaire Entrée.
    event.preventDefault();
    event.stopPropagation();
    confirm.click();
  };

  open(): void {
    this.previousFocus = this.contentEl.ownerDocument.activeElement as HTMLElement | null;
    super.open();
  }

  onOpen(): void {
    this.vueHost = mountVue(this.contentEl, this.component(), () => this.props());
    this.modalEl.removeEventListener('keydown', this.onKeydown, true);
    this.modalEl.addEventListener('keydown', this.onKeydown, true);
    if (this.focusTimer !== undefined) clearTimeout(this.focusTimer);
    this.focusTimer = setTimeout(() => this.focusInitial(), MODAL_FOCUS_DELAY);
  }

  onClose(): void {
    if (this.focusTimer !== undefined) {
      clearTimeout(this.focusTimer);
      this.focusTimer = undefined;
    }
    this.modalEl.removeEventListener('keydown', this.onKeydown, true);
    this.vueHost?.unmount();
    this.vueHost = null;

    const previous = this.previousFocus;
    this.previousFocus = null;
    const doc = this.contentEl.ownerDocument;
    const active = doc.activeElement;
    const focusMovedOutside = active && active !== doc.body && active !== doc.documentElement
      && !this.modalEl.contains(active);
    if (!focusMovedOutside && previous?.isConnected && typeof previous.focus === 'function') previous.focus();
  }

  private focusInitial(): void {
    this.focusTimer = undefined;
    if (!this.vueHost) return;
    const target = initialFocus(this.contentEl);
    if (!target?.isConnected) return;
    target.focus();
    if ((target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') && target.hasAttribute('data-modal-select')) {
      (target as HTMLInputElement | HTMLTextAreaElement).select();
    }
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
