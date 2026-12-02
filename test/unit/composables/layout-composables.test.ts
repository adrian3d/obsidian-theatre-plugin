import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_LAYOUT, LAYOUT_PRESETS, withValidNumbers } from '../../../src/layout';
import { createLayoutDraft } from '../../../src/composables/layout-draft';
import { useSavedLayouts } from '../../../src/composables/useSavedLayouts';

describe('withValidNumbers', () => {
  it('remplace un nombre vide, négatif ou infini par la valeur du manuscrit', () => {
    const fixed = withValidNumbers({ ...DEFAULT_LAYOUT, fontSize: '' as never, marginTop: -2, notesColumn: Infinity, lineHeight: 1.2 });
    expect([fixed.fontSize, fixed.marginTop, fixed.notesColumn, fixed.lineHeight]).toEqual([DEFAULT_LAYOUT.fontSize, DEFAULT_LAYOUT.marginTop, DEFAULT_LAYOUT.notesColumn, 1.2]);
  });

  it('ne touche ni aux textes ni aux cases', () => {
    const fixed = withValidNumbers({ ...DEFAULT_LAYOUT, pageSize: 'A5', justify: true });
    expect([fixed.pageSize, fixed.justify]).toEqual(['A5', true]);
  });
});

describe('createLayoutDraft', () => {
  it('modifie un réglage par ses champs et le lit dans la mise en page, sans toucher au modèle de départ', () => {
    const draft = createLayoutDraft(DEFAULT_LAYOUT);
    const f = draft.fields('fontSize', 'pageSize');
    f.fontSize = 14;
    f.pageSize = 'A5';
    expect([draft.layout.fontSize, draft.layout.pageSize]).toEqual([14, 'A5']);
    expect(DEFAULT_LAYOUT.fontSize).toBe(12);
  });

  it('les champs suivent un modèle appliqué ensuite', () => {
    const draft = createLayoutDraft(DEFAULT_LAYOUT);
    const f = draft.fields('pageSize');
    draft.apply(LAYOUT_PRESETS[1].options);
    expect(f.pageSize).toBe('A5');
  });

  it('applique un modèle entier', () => {
    const draft = createLayoutDraft(DEFAULT_LAYOUT);
    draft.apply(LAYOUT_PRESETS[1].options);
    expect({ ...draft.layout }).toEqual(LAYOUT_PRESETS[1].options);
  });

  it('cleaned() renvoie une copie aux nombres valides', () => {
    const draft = createLayoutDraft(DEFAULT_LAYOUT);
    draft.fields('marginLeft').marginLeft = -1;
    expect(draft.cleaned().marginLeft).toBe(DEFAULT_LAYOUT.marginLeft);
  });
});

describe('useSavedLayouts', () => {
  const atelier = { name: 'Atelier', sceneCast: true, options: { ...DEFAULT_LAYOUT, fontSize: 14 } };

  it('ajoute les modèles enregistrés après les cinq modèles fournis', () => {
    const { presets } = useSavedLayouts([atelier], vi.fn());
    expect(presets.value.map(p => p.label).slice(5)).toEqual(['Atelier']);
    expect(presets.value).toHaveLength(6);
  });

  it('enregistrer et oublier préviennent avec la nouvelle liste', () => {
    const persist = vi.fn();
    const { save, forget, saved } = useSavedLayouts([], persist);

    save(atelier);
    forget('atelier');

    expect(persist.mock.calls.map(([list]) => list.map((s: { name: string }) => s.name))).toEqual([['Atelier'], []]);
    expect(saved.value).toEqual([]);
  });
});
