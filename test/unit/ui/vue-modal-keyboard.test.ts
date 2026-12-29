import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { VueModal } from '../../../src/ui/vue-modal';
import { ConfirmModal } from '../../../src/modals/confirm-modal';

const KeyboardForm = defineComponent({
  emits: ['confirm', 'cancel'],
  setup(_, { emit }) {
    return () => h('div', [
      h('input', {
        value: 'Hamlet',
        'data-modal-autofocus': '',
        'data-modal-select': '',
        onKeydown: (event: KeyboardEvent) => { if (event.key === 'Enter') emit('confirm'); },
      }),
      h('textarea'),
      h('select'),
      h('button', { class: 'theatre-confirm-btn', onClick: () => emit('confirm') }, 'Confirmer'),
      h('button', { class: 'theatre-cancel-btn', onClick: () => emit('cancel') }, 'Annuler'),
    ]);
  },
});

class TestModal extends VueModal {
  constructor(private extra: Record<string, unknown>) { super({} as never); }
  protected component() { return KeyboardForm; }
  protected props() { return this.extra; }
}

let opened: VueModal | null = null;

function open<T extends VueModal>(modal: T): T {
  opened = modal;
  modal.open();
  return modal;
}

function key(target: Element, key: string): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  opened?.close();
  opened = null;
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('VueModal : contrat clavier commun', () => {
  it('focus le champ déclaré et sélectionne son texte après l’ouverture', () => {
    vi.useFakeTimers();
    const modal = open(new TestModal({ onConfirm: vi.fn(), onCancel: vi.fn() }));
    const input = modal.contentEl.querySelector<HTMLInputElement>('input')!;

    vi.advanceTimersByTime(50);

    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 'Hamlet'.length]);
  });

  it('focus l’annulation par défaut quand la modale n’a aucun champ', () => {
    vi.useFakeTimers();
    const modal = open(new ConfirmModal({} as never, {
      title: 'Confirmation', paragraphs: [], confirmLabel: 'Continuer', action: 'Test', onConfirm: async () => undefined,
    }));

    vi.advanceTimersByTime(50);

    expect(document.activeElement).toBe(modal.contentEl.querySelector('.theatre-cancel-btn'));
  });

  it('valide une seule fois avec Entrée depuis un champ, même avec un gestionnaire local', () => {
    const onConfirm = vi.fn();
    const modal = open(new TestModal({ onConfirm, onCancel: vi.fn() }));
    const input = modal.contentEl.querySelector('input')!;

    const event = key(input, 'Enter');

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
  });

  it('laisse Entrée native aux zones multilignes, listes et boutons', () => {
    const onConfirm = vi.fn();
    const modal = open(new TestModal({ onConfirm, onCancel: vi.fn() }));

    for (const selector of ['textarea', 'select', '.theatre-cancel-btn']) {
      const event = key(modal.contentEl.querySelector(selector)!, 'Enter');
      expect(event.defaultPrevented).toBe(false);
    }
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('annule avec Échap et empêche la propagation native', () => {
    const modal = open(new TestModal({ onConfirm: vi.fn(), onCancel: vi.fn() }));
    const close = vi.spyOn(modal, 'close');

    const event = key(modal.contentEl.querySelector('input')!, 'Escape');

    expect(close).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
    expect(modal.contentEl.childNodes).toHaveLength(0);
  });

  it('rend le focus à l’élément actif avant l’ouverture', () => {
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();
    const modal = open(new TestModal({ onConfirm: vi.fn(), onCancel: vi.fn() }));
    modal.contentEl.querySelector('input')!.focus();

    modal.close();

    expect(document.activeElement).toBe(outside);
  });

  it('ne vole pas le focus à une modale ouverte par-dessus', () => {
    const first = open(new TestModal({ onConfirm: vi.fn(), onCancel: vi.fn() }));
    first.contentEl.querySelector('input')!.focus();
    const second = open(new TestModal({ onConfirm: vi.fn(), onCancel: vi.fn() }));
    const secondInput = second.contentEl.querySelector('input')!;
    secondInput.focus();

    first.close();

    expect(document.activeElement).toBe(secondInput);
    second.close();
  });
});
