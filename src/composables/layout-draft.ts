import { computed, inject, provide, reactive, readonly, type InjectionKey } from 'vue';
import { withValidNumbers, type LayoutOptions } from '../layout';

/** Mise en page en cours de réglage dans la fenêtre d'export, partagée par ses champs. */
export interface LayoutDraft {
  readonly layout: Readonly<LayoutOptions>;
  /** Réglages liés à la mise en page, pour `v-model="f.fontSize"` : chaque écriture la modifie. */
  fields<K extends keyof LayoutOptions>(...keys: K[]): { [P in K]: LayoutOptions[P] };
  apply(options: LayoutOptions): void;
  cleaned(): LayoutOptions;
}

const LAYOUT_DRAFT: InjectionKey<LayoutDraft> = Symbol('layout-draft');

export function createLayoutDraft(initial: LayoutOptions): LayoutDraft {
  const layout = reactive<LayoutOptions>({ ...initial });
  return {
    layout: readonly(layout) as Readonly<LayoutOptions>,
    fields: (...keys) => reactive(Object.fromEntries(keys.map(key => [key, computed({
      get: () => layout[key],
      set: value => { layout[key] = value; },
    })]))) as never,
    apply: options => { Object.assign(layout, options); },
    cleaned: () => withValidNumbers({ ...layout }),
  };
}

export function provideLayoutDraft(initial: LayoutOptions): LayoutDraft {
  const draft = createLayoutDraft(initial);
  provide(LAYOUT_DRAFT, draft);
  return draft;
}

export function useLayoutDraft(): LayoutDraft {
  const draft = inject(LAYOUT_DRAFT);
  if (!draft) throw new Error('useLayoutDraft() demande un provideLayoutDraft() dans un composant parent.');
  return draft;
}
