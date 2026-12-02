import { describe, expect, it } from 'vitest';
import { addKinship, familyTreeBlock, missingKinship, type BreadcrumbsSettings } from '../../src/breadcrumbs';

/** Les réglages d'un Breadcrumbs neuf, réduits à ce qu'on touche. */
const fresh = (): BreadcrumbsSettings => ({
  edge_fields: ['up', 'down', 'same', 'next', 'prev'].map(label => ({ label })),
  edge_field_groups: [
    { label: 'ups', fields: ['up'] }, { label: 'downs', fields: ['down'] }, { label: 'sames', fields: ['same'] },
    { label: 'nexts', fields: ['next'] }, { label: 'prevs', fields: ['prev'] },
  ],
  implied_relations: { transitive: [{ name: '', rounds: 1, chain: [{ field: 'up' }], close_field: 'down', close_reversed: true }] },
});

describe('réglages de Breadcrumbs', () => {
  it('dit en clair ce qui manque pour lire la parenté des fiches', () => {
    expect(missingKinship(fresh())).toEqual([
      '« parents » : en haut de l’arbre',
      '« enfants » : en bas de l’arbre',
      '« conjoint » : à côté',
      '« fratrie » : à côté',
      '« parents » d’une fiche donne « enfants » à l’autre',
      '« enfants » d’une fiche donne « parents » à l’autre',
      '« conjoint » d’une fiche donne « conjoint » à l’autre',
      '« fratrie » d’une fiche donne « fratrie » à l’autre',
    ]);
  });

  it('ajoute champs, familles et réciproques sans rien retirer, une seule fois', () => {
    const s = fresh();
    addKinship(s);
    addKinship(s);

    expect(missingKinship(s)).toEqual([]);
    expect(s.edge_fields.map(f => f.label)).toEqual(['up', 'down', 'same', 'next', 'prev', 'parents', 'enfants', 'conjoint', 'fratrie']);
    expect(s.edge_field_groups.map(g => [g.label, g.fields])).toEqual([
      ['ups', ['up', 'parents']], ['downs', ['down', 'enfants']], ['sames', ['same', 'conjoint', 'fratrie']],
      ['nexts', ['next']], ['prevs', ['prev']],
    ]);
    expect(s.implied_relations.transitive).toHaveLength(5);
    expect(s.implied_relations.transitive[1]).toEqual({ name: 'Théâtre Writer', rounds: 1, chain: [{ field: 'parents' }], close_field: 'enfants', close_reversed: true });
  });

  it('crée une famille de champs absente', () => {
    const s: BreadcrumbsSettings = { ...fresh(), edge_field_groups: [] };
    addKinship(s);
    expect(s.edge_field_groups.map(g => g.label)).toEqual(['ups', 'downs', 'sames']);
  });

  it('écrit le bloc de l’arbre, dessiné depuis la fiche de l’ancêtre', () => {
    expect(familyTreeBlock('P/Personnages/MARTHE.md')).toBe([
      '```breadcrumbs', 'type: mermaid', 'start-note: P/Personnages/MARTHE.md',
      'fields: [enfants, conjoint, fratrie]', 'depth: [0, 10]', 'mermaid-direction: TB', '```',
    ].join('\n'));
  });
});
