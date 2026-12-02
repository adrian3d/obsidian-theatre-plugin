import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import PlayReader from '../../../src/components/PlayReader.vue';

const refreshButton = (w: VueWrapper) => w.find('button.theatre-refresh-btn');

function controllable() {
  const resolvers: (() => void)[] = [];
  const render = vi.fn((_el: HTMLElement) => new Promise<void>(resolve => { resolvers.push(resolve); }));
  const finish = async () => { resolvers.shift()?.(); await flushPromises(); };
  return { render, finish };
}

describe('PlayReader', () => {
  it('affiche le titre de la pièce dans la barre d\'outils', () => {
    const wrapper = mount(PlayReader, { props: { title: 'Hamlet', render: async () => undefined } });

    expect(wrapper.find('.theatre-reader .theatre-reader-toolbar .theatre-reader-title').text()).toBe('📖 Hamlet');
    expect(refreshButton(wrapper).text()).toBe('↻ Actualiser');
  });

  it('confie le corps de la relecture à render dès l\'ouverture', async () => {
    const render = vi.fn(async (el: HTMLElement) => { el.innerHTML = '<h2 class="theatre-reader-act">Acte I</h2>'; });
    const wrapper = mount(PlayReader, { props: { title: 'Hamlet', render } });
    await flushPromises();

    const body = wrapper.find('.theatre-reader-body');
    expect(render).toHaveBeenCalledOnce();
    expect(render).toHaveBeenCalledWith(body.element);
    expect(body.classes()).toContain('markdown-rendered');
    expect(body.find('.theatre-reader-act').text()).toBe('Acte I');
  });

  it('désactive « Actualiser » pendant le rendu et le réactive ensuite', async () => {
    const { render, finish } = controllable();
    const wrapper = mount(PlayReader, { props: { title: 'Hamlet', render } });
    await flushPromises();

    const during = (refreshButton(wrapper).element as HTMLButtonElement).disabled;
    await finish();

    expect(during).toBe(true);
    expect((refreshButton(wrapper).element as HTMLButtonElement).disabled).toBe(false);
  });

  it('relance le rendu par « ↻ Actualiser »', async () => {
    const render = vi.fn(async () => undefined);
    const wrapper = mount(PlayReader, { props: { title: 'Hamlet', render } });
    await flushPromises();

    await refreshButton(wrapper).trigger('click');
    await flushPromises();

    expect(render).toHaveBeenCalledTimes(2);
  });

  it('regroupe les rafraîchissements demandés pendant un rendu en un seul rendu supplémentaire', async () => {
    const { render, finish } = controllable();
    const wrapper = mount(PlayReader, { props: { title: 'Hamlet', render, revision: 0 } });
    await flushPromises();

    await wrapper.setProps({ revision: 1 });
    await wrapper.setProps({ revision: 2 });
    await wrapper.setProps({ revision: 3 });
    const whileBusy = render.mock.calls.length;
    await finish();
    await finish();

    expect(whileBusy).toBe(1);
    expect(render).toHaveBeenCalledTimes(2);
    expect((refreshButton(wrapper).element as HTMLButtonElement).disabled).toBe(false);
  });

  it('signale un rendu en échec et réactive « Actualiser »', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const render = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('fichier illisible'));
    const wrapper = mount(PlayReader, { props: { title: 'Hamlet', render, revision: 0 } });
    await flushPromises();

    await wrapper.setProps({ revision: 1 });
    await flushPromises();

    expect(render).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledWith('[Théâtre Writer] Relecture impossible :', new Error('fichier illisible'));
    expect((refreshButton(wrapper).element as HTMLButtonElement).disabled).toBe(false);
  });
});
