import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, shallowRef, nextTick } from 'vue';
import { mountVue } from '../../../src/ui/vue-host';
import { VueModal } from '../../../src/ui/vue-modal';
import { notices } from '../../obsidian';

const Greeting = defineComponent({
  props: { name: { type: String, required: true } },
  emits: ['done'],
  setup(props, { emit }) {
    return () => h('button', { onClick: () => emit('done', props.name) }, `Bonjour ${props.name}`);
  },
});

describe('mountVue', () => {
  it('rend le composant avec les props données', () => {
    const el = document.createElement('div');
    mountVue(el, Greeting, () => ({ name: 'Hamlet' }));
    expect(el.textContent).toBe('Bonjour Hamlet');
  });

  it('suit une ref lue dans les props : changer « Hamlet » en « Ophélie » met le rendu à jour', async () => {
    const el = document.createElement('div');
    const name = shallowRef('Hamlet');
    mountVue(el, Greeting, () => ({ name: name.value }));
    name.value = 'Ophélie';
    await nextTick();
    expect(el.textContent).toBe('Bonjour Ophélie');
  });

  it('transmet les événements émis aux écouteurs on…', () => {
    const el = document.createElement('div');
    const onDone = vi.fn();
    mountVue(el, Greeting, () => ({ name: 'Hamlet', onDone }));
    el.querySelector('button')!.click();
    expect(onDone).toHaveBeenCalledWith('Hamlet');
  });

  it('vide l’élément au démontage', () => {
    const el = document.createElement('div');
    const host = mountVue(el, Greeting, () => ({ name: 'Hamlet' }));
    host.unmount();
    expect(el.childNodes).toHaveLength(0);
  });
});

class GreetingModal extends VueModal {
  constructor(private action: () => Promise<void>) { super({} as never); }
  protected component() { return Greeting; }
  protected props() { return { name: 'Hamlet', onDone: () => this.closeAfter('Salutation', this.action) }; }
}

describe('VueModal', () => {
  it('monte le composant à l’ouverture et le démonte à la fermeture', () => {
    const modal = new GreetingModal(async () => undefined);
    modal.open();
    expect(modal.contentEl.textContent).toBe('Bonjour Hamlet');
    modal.close();
    expect(modal.contentEl.childNodes).toHaveLength(0);
  });

  it('closeAfter ferme la modale une fois l’action faite', async () => {
    const action = vi.fn(async () => undefined);
    const modal = new GreetingModal(action);
    const close = vi.spyOn(modal, 'close');
    modal.open();
    modal.contentEl.querySelector('button')!.click();
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    expect(action).toHaveBeenCalledOnce();
  });

  it('closeAfter signale l’erreur « disque plein » et ferme quand même', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const modal = new GreetingModal(async () => { throw new Error('disque plein'); });
    const close = vi.spyOn(modal, 'close');
    modal.open();
    modal.contentEl.querySelector('button')!.click();
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    expect(notices.at(-1)?.message).toBe('Salutation impossible : disque plein.');
  });
});
