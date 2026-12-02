import { TFile, normalizePath, type App } from 'obsidian';
import { ensureFolder, resolvePlayFrom, safeFilename, sideFolderPath } from './assembler';
import { familyTreeBlock } from './breadcrumbs';
import { breadcrumbsPlugin } from './breadcrumbs-bridge';
import { families, KINSHIP_KINDS, type Family } from './kinship';
import { characterLinks, type FixedLink } from './relations';
import { loadRelations } from './relations-query';

export const FAMILY_TREE_PAGE = 'Arbre généalogique.md';

/** Les liens de parenté d'un membre, réciproques compris : « **PAUL** — Parents : MARTHE · Conjoint : CLAIRE ». */
function kinLine(links: FixedLink[], name: string): string | null {
  const parts = characterLinks(links, name)
    .filter(l => (KINSHIP_KINDS as readonly string[]).includes(l.kind))
    .map(l => `${l.label} : ${l.names.join(', ')}`);
  return parts.length ? `- **${name}** — ${parts.join(' · ')}` : null;
}

/**
 * Page du carnet : pour chaque famille, ses liens de parenté en clair, puis l'arbre que Breadcrumbs dessine
 * depuis la fiche de son ancêtre.
 */
export function familyTreeMarkdown(title: string, trees: { family: Family; sheet: string }[], links: FixedLink[]): string {
  const head = [
    `# Arbre généalogique — ${title}`,
    '',
    '> [!info] Page tenue à jour par Théâtre Writer',
    '> Les liens de parenté se notent dans les fiches (« Ajouter un lien entre personnages… ») ; l’arbre est dessiné par le plugin Breadcrumbs.',
    '',
  ];
  if (!trees.length) return [...head, 'Aucun lien de parenté dans les fiches.', ''].join('\n');
  return [...head, ...trees.flatMap(({ family, sheet }) => [
    `## ${family.root}`,
    '',
    ...family.members.flatMap(m => kinLine(links, m) ?? []),
    '',
    familyTreeBlock(sheet),
    '',
  ])].join('\n');
}

/**
 * Réécrit la page de l'arbre d'après les fiches ; créée au premier appel. Breadcrumbs ne relit pas les notes
 * modifiées de lui-même : quand la parenté change, on lui demande de reconstruire son graphe.
 */
export async function syncFamilyTreePage(app: App, from: TFile): Promise<TFile> {
  const play   = resolvePlayFrom(app, from);
  const data   = await loadRelations(app, from);
  const sheets = sideFolderPath(play, 'Personnages');
  const sheetOf = (name: string) => {
    const path = normalizePath(`${sheets}/${safeFilename(name)}.md`);
    return app.vault.getAbstractFileByPath(path) instanceof TFile ? path : null;
  };
  // Un arbre part d'une fiche qui existe : l'ancêtre, sinon le premier membre qui en a une.
  const trees = families(data.links, data.characters).flatMap(family => {
    const start = [family.root, ...family.members].find(sheetOf);
    return start ? [{ family: { ...family, root: start }, sheet: sheetOf(start)! }] : [];
  });

  const carnet = sideFolderPath(play, 'Carnet');
  await ensureFolder(app, carnet);
  const path     = normalizePath(`${carnet}/${FAMILY_TREE_PAGE}`);
  const content  = familyTreeMarkdown(data.title, trees, data.links);
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof TFile && (await app.vault.read(existing)) === content) return existing;
  const file = existing instanceof TFile ? existing : await app.vault.create(path, content);
  if (existing instanceof TFile) await app.vault.modify(existing, content);
  await breadcrumbsPlugin(app)?.rebuildGraph();
  return file;
}
