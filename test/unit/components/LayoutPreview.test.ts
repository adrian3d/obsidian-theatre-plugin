import { describe, expect, it } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import LayoutPreview from '../../../src/components/LayoutPreview.vue';
import { DEFAULT_LAYOUT, LAYOUT_PRESETS, type LayoutOptions } from '../../../src/layout';

const preset = (id: string) => LAYOUT_PRESETS.find(p => p.id === id)!.options;

function mountPreview(options: LayoutOptions = DEFAULT_LAYOUT, sceneCast = false, width = 112) {
  return mount(LayoutPreview, { props: { options, sceneCast, width } });
}

const scopeOf = (w: VueWrapper) => w.classes().find(c => c.startsWith('theatre-lp-'))!;
const zoomOf = (w: VueWrapper) => Number((w.element as HTMLElement).style.getPropertyValue('zoom'));

describe('LayoutPreview', () => {
  it('rend une page d\'exemple dans un bloc theatre-layout-preview', () => {
    const wrapper = mountPreview();

    expect(wrapper.classes()).toContain('theatre-layout-preview');
    expect(wrapper.find('.page .page-body').exists()).toBe(true);
    expect(wrapper.text()).toContain('Le dernier train');
  });

  it('cantonne sa feuille de style à une classe propre à chaque aperçu', () => {
    const a = mountPreview();
    const b = mountPreview();

    expect(scopeOf(a)).toMatch(/^theatre-lp-[a-z0-9]+$/);
    expect(scopeOf(a)).not.toBe(scopeOf(b));
    expect(a.find('style').text()).toContain(`.${scopeOf(a)}`);
    expect(a.find('style').text()).not.toContain(`.${scopeOf(b)}`);
  });

  it('réduit une page A4 à la largeur demandée : 112 px', () => {
    const wrapper = mountPreview(DEFAULT_LAYOUT, false, 112);

    expect(zoomOf(wrapper)).toBeCloseTo(112 / (210 * 96 / 25.4));
  });

  it('réduit moins une page A5, plus étroite', () => {
    const wrapper = mountPreview(preset('edition'), false, 300);

    expect(zoomOf(wrapper)).toBeCloseTo(300 / (148 * 96 / 25.4));
  });

  it('ajoute la colonne de notes quand la mise en page en prévoit une', () => {
    expect(mountPreview(DEFAULT_LAYOUT).find('.page-notes').exists()).toBe(false);
    expect(mountPreview(preset('prompt-book')).find('.page-notes').exists()).toBe(true);
  });

  it('écrit le numéro de page « 23 » ou « 1-2-1. » selon la forme choisie', () => {
    expect(mountPreview(DEFAULT_LAYOUT).text()).toContain('23');
    expect(mountPreview(preset('us')).text()).toContain('1-2-1.');
  });

  it('suit les changements de mise en page', async () => {
    const wrapper = mountPreview(DEFAULT_LAYOUT);

    await wrapper.setProps({ options: { ...DEFAULT_LAYOUT, notesColumn: 40 } });

    expect(wrapper.find('.page-notes').exists()).toBe(true);
  });

  it('ajoute les personnages présents en tête de scène quand on le demande', async () => {
    const wrapper = mountPreview(DEFAULT_LAYOUT, false);
    const without = wrapper.find('.scene-cast').exists();

    await wrapper.setProps({ sceneCast: true });

    expect(without).toBe(false);
    expect(wrapper.find('.scene-cast').text()).toBe('BOB, ALICE');
  });
});
