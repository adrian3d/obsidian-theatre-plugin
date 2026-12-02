/**
 * Ce que Théâtre Writer touche des réglages du plugin communautaire Breadcrumbs (facultatif) : les champs
 * de parenté des fiches, rangés dans ses familles de champs, et leurs réciproques.
 * @see https://github.com/SkepticMystic/breadcrumbs (src/interfaces/settings.ts)
 */

export interface BreadcrumbsSettings {
  edge_fields:       { label: string }[];
  edge_field_groups: { label: string; fields: string[] }[];
  implied_relations: {
    transitive: { name: string; rounds: number; chain: { field: string }[]; close_field: string; close_reversed: boolean }[];
  };
}

/** Champ de la fiche → famille de champs de Breadcrumbs : les parents en haut, les enfants en bas, le reste à côté. */
const FIELD_GROUPS: Record<string, string> = { parents: 'ups', enfants: 'downs', conjoint: 'sames', fratrie: 'sames' };

/** Réciproques : la fiche qui n'écrit qu'un côté du lien suffit. */
const RECIPROCALS: [string, string][] = [['parents', 'enfants'], ['enfants', 'parents'], ['conjoint', 'conjoint'], ['fratrie', 'fratrie']];

const RULE_NAME = 'Théâtre Writer';

const PLACE: Record<string, string> = { ups: 'en haut de l’arbre', downs: 'en bas de l’arbre', sames: 'à côté' };

/** Ce qui manque à Breadcrumbs pour lire la parenté des fiches, dit pour l'auteur ; vide : rien à faire. */
export function missingKinship(s: BreadcrumbsSettings): string[] {
  const fields = new Set(s.edge_fields.map(f => f.label));
  const grouped = (field: string) => s.edge_field_groups.some(g => g.label === FIELD_GROUPS[field] && g.fields.includes(field));
  const closed  = (a: string, b: string) => s.implied_relations.transitive.some(r =>
    r.chain.length === 1 && r.chain[0].field === a && r.close_field === b && r.close_reversed);
  return [
    ...Object.keys(FIELD_GROUPS).filter(f => !fields.has(f) || !grouped(f)).map(f => `« ${f} » : ${PLACE[FIELD_GROUPS[f]]}`),
    ...RECIPROCALS.filter(([a, b]) => !closed(a, b)).map(([a, b]) => `« ${a} » d’une fiche donne « ${b} » à l’autre`),
  ];
}

/** Ajoute aux réglages, en place, les champs de parenté, leurs familles et leurs réciproques, sans rien retirer. */
export function addKinship(s: BreadcrumbsSettings): void {
  for (const [field, group] of Object.entries(FIELD_GROUPS)) {
    if (!s.edge_fields.some(f => f.label === field)) s.edge_fields.push({ label: field });
    let g = s.edge_field_groups.find(x => x.label === group);
    if (!g) { g = { label: group, fields: [] }; s.edge_field_groups.push(g); }
    if (!g.fields.includes(field)) g.fields.push(field);
  }
  for (const [a, b] of RECIPROCALS) {
    const exists = s.implied_relations.transitive.some(r =>
      r.chain.length === 1 && r.chain[0].field === a && r.close_field === b && r.close_reversed);
    if (!exists) s.implied_relations.transitive.push({ name: RULE_NAME, rounds: 1, chain: [{ field: a }], close_field: b, close_reversed: true });
  }
}

/** Bloc de code Breadcrumbs : l'arbre d'une famille, dessiné depuis son ancêtre. */
export function familyTreeBlock(rootSheet: string): string {
  return [
    '```breadcrumbs',
    'type: mermaid',
    `start-note: ${rootSheet}`,
    'fields: [enfants, conjoint, fratrie]',
    'depth: [0, 10]',
    'mermaid-direction: TB',
    '```',
  ].join('\n');
}
