import { MarkdownView, type App, type Editor, type TFile } from 'obsidian';
import { resolvePlayFrom } from '../assembler';
import { nameKey } from '../cast';
import type { TheatreHost } from '../host';
import { AddLinkModal, RapportModal } from '../modals/relation-modals';
import { CHARACTER_RE } from '../parser';
import { loadRelations } from '../relations-query';
import { characterStats, sceneAt } from '../stats';
import { RELATION_MATRIX_VIEW_TYPE, RelationMatrixView } from '../relation-matrix-view';
import { writeRelationCanvas } from '../relation-canvas-file';
import { activeMarkdownFile, corePluginEnabled, type Feature } from './feature';
import { RapportSuggest } from '../rapport-suggest';
import { breadcrumbsPlugin, teachKinship } from '../breadcrumbs-bridge';
import { missingKinship } from '../breadcrumbs';
import { syncFamilyTreePage } from '../family-tree-page';
import { ConfirmModal } from '../modals/confirm-modal';
import { openAt, openPlayView } from '../ui/open-at';
import { attempt } from '../ui/notify';

/** Relations entre personnages : liens fixes dans les fiches, rapports qui évoluent dans les scènes. */
export const relationFeature: Feature = ({ plugin, app, host }) => {
  plugin.registerEditorSuggest(new RapportSuggest(app, host));
  plugin.registerView(RELATION_MATRIX_VIEW_TYPE, leaf => new RelationMatrixView(leaf, () => corePluginEnabled(app, 'canvas')));

  plugin.addCommand({
    id: 'relation-matrix',
    name: 'Matrice des relations',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (!checking) attempt('Ouverture de la matrice', () => openPlayView(app, RELATION_MATRIX_VIEW_TYPE, file));
      return true;
    },
  });

  plugin.addCommand({
    id: 'relation-canvas',
    name: 'Carte des relations (Canvas)',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file || !corePluginEnabled(app, 'canvas')) return false;
      if (!checking) attempt('Création de la carte', () => writeRelationCanvas(app, file));
      return true;
    },
  });

  plugin.addCommand({
    id: 'family-tree',
    name: 'Arbre généalogique (Breadcrumbs)',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file || !breadcrumbsPlugin(app)) return false;
      if (!checking) attempt('Ouverture de l’arbre', () => openFamilyTree(app, file));
      return true;
    },
  });

  plugin.addCommand({
    id: 'mark-relation',
    name: 'Noter un rapport…',
    editorCallback: (editor: Editor, view) => { const file = view.file; if (file) attempt('Préparation du repère', () => openMarker(app, host, editor, file)); },
  });

  plugin.addCommand({
    id: 'add-link',
    name: 'Ajouter un lien entre personnages…',
    checkCallback: (checking: boolean) => {
      const file = activeMarkdownFile(app);
      if (!file) return false;
      if (!checking) attempt('Préparation du lien', () => openAddLink(app, host, file));
      return true;
    },
  });
};

/** Les personnages de la pièce, quel que soit le fichier ouvert (scène, fiche, carnet). */
async function playCharacters(app: App, host: Pick<TheatreHost, 'characters'>, file: TFile): Promise<string[]> {
  const play   = resolvePlayFrom(app, file);
  const anchor = play.files.includes(file) ? file : play.castFile ?? play.files[0];
  return (await host.characters.playCast(anchor)).names;
}

function replyName(line: string): string {
  return line.trim().match(CHARACTER_RE)?.[1].trim() ?? '';
}

/** Personnages qui parlent dans la scène du curseur, et celui de la réplique la plus proche au-dessus. */
function sceneContext(editor: Editor): { sceneCharacters: string[]; speaker: string } {
  const lines  = editor.getValue().split('\n');
  const cursor = editor.getCursor().line;
  const span   = sceneAt(lines, cursor);
  const sceneCharacters = [...characterStats(lines.slice(span.from, span.to).join('\n')).keys()];
  for (let i = cursor; i >= span.from; i--) {
    const name = replyName(lines[i]);
    if (name) return { sceneCharacters, speaker: name };
  }
  return { sceneCharacters, speaker: sceneCharacters[0] ?? '' };
}

/** Rapports déjà employés, du plus fréquent au plus rare. */
async function knownNatures(app: App, file: TFile): Promise<string[]> {
  const counts = new Map<string, { nature: string; n: number }>();
  for (const s of (await loadRelations(app, file)).steps) {
    const key = s.nature.toLocaleLowerCase('fr');
    counts.set(key, { nature: s.nature, n: (counts.get(key)?.n ?? 0) + 1 });
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.nature.localeCompare(b.nature, 'fr')).map(c => c.nature);
}

async function openMarker(app: App, host: TheatreHost, editor: Editor, file: TFile): Promise<void> {
  const { sceneCharacters, speaker } = sceneContext(editor);
  new RapportModal(app, editor, {
    characters:  await playCharacters(app, host, file),
    sceneCharacters,
    natures:     await knownNatures(app, file),
    initialFrom: speaker,
  }).open();
}

async function openAddLink(app: App, host: TheatreHost, file: TFile): Promise<void> {
  const characters = await playCharacters(app, host, file);
  const declared   = app.metadataCache.getFileCache(file)?.frontmatter?.personnage;
  const view       = app.workspace.getActiveViewOfType(MarkdownView);
  const onLine     = view?.file === file ? replyName(view.editor.getLine(view.editor.getCursor().line)) : '';
  const initial    = typeof declared === 'string' && declared ? declared : onLine;
  const known      = characters.find(c => nameKey(c) === nameKey(initial)) ?? initial;
  new AddLinkModal(app, file, known && !characters.includes(known) ? [known, ...characters] : characters, known).open();
}

/**
 * L'arbre est dessiné par Breadcrumbs, qui doit connaître les champs de parenté des fiches : on lui apprend,
 * avec l'accord de l'auteur, puisque ce sont les réglages d'un autre plugin.
 */
async function openFamilyTree(app: App, file: TFile): Promise<void> {
  const breadcrumbs = breadcrumbsPlugin(app);
  if (!breadcrumbs) return;
  const show = async () => { await openAt(app, await syncFamilyTreePage(app, file)); };
  const missing = missingKinship(breadcrumbs.settings);
  if (!missing.length) return show();
  new ConfirmModal(app, {
    title:        'Arbre généalogique',
    paragraphs:   ['Breadcrumbs ne connaît pas encore les liens de parenté des fiches. Théâtre Writer peut les ajouter à ses réglages :'],
    items:        missing,
    after:        ['Rien n’est retiré des réglages de Breadcrumbs ; vous pourrez les retoucher dans ses paramètres.'],
    confirmLabel: 'Ajouter et afficher l’arbre',
    action:       'Ouverture de l’arbre',
    onConfirm:    async () => { await teachKinship(breadcrumbs); await show(); },
  }).open();
}
