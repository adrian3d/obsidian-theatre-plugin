# Théâtre Writer — Plugin Obsidian

Plugin Obsidian pour l'écriture de pièces de théâtre en Markdown étendu.

## Stack

- TypeScript + esbuild (`esbuild.config.mjs`)
- `isDesktopOnly: true` — utilise Node.js (`zlib`, `fs`, `path`) + Electron
- **Vue 3** (SFC `.vue`) pour l'UI — compilé par `unplugin-vue` dans esbuild. Forcé en
  build *runtime-only* (`alias: { vue: 'vue/dist/vue.runtime.esm-bundler.js' }`) car les
  templates sont pré-compilés ; ne PAS mettre `vue` dans `external`. ZIP, ODT et EPUB toujours
  écrits à la main (pas de dépendance tierce pour la logique).
- **CodeMirror 6** pour l'éditeur (`src/editor/`) : `@codemirror/state` et `@codemirror/view`
  sont fournis par Obsidian (marqués `external`), jamais embarqués.
- npm tourne **uniquement dans Docker** (`compose.yaml`, piloté par le `Makefile`) : `make build`,
  `make dev` (watch), `make typecheck`, `make test`, `make npm c="…"`. Ne pas lancer `npm`/`npx` sur l'hôte.
  `make typecheck` passe par `vue-tsc` : `src/`, composants `.vue` et `test/`.
- Release : `make release V=patch|minor|major` puis `git push --follow-tags` ; la CI
  (`.github/workflows/release.yml`) publie `main.js`, `manifest.json`, `styles.css` en brouillon.
  `main.js` n'est pas versionné. `minAppVersion` 1.4.4 (requis par `processFrontMatter`).

### Conception des modules

- Appliquer **SOLID** aux nouveaux modules : une responsabilité par module (SRP), des extensions par composition plutôt que par modification du code existant (OCP), le respect des contrats (LSP), des interfaces minimales (ISP) et des dépendances abstraites (DIP).

### Pattern d'intégration Vue

Les modales (`Modal`) et les vues (`ItemView`) restent des **coquilles natives Obsidian** ; le composant Vue
n'est qu'un affichage. Bases communes dans `src/ui/` :
- `mountVue(el, Composant, () => props)` (`vue-host.ts`) : `props` est relu à chaque rendu, donc une ref lue dedans
  met le composant à jour. Démontage par `unmount()`, qui vide l'élément.
- `VueModal` (`vue-modal.ts`) : `component()` + `props()`, montage à `onOpen`, démontage à `onClose`.
  Focus initial/retour et touches `Entrée`/`Échap` centralisés ; les contrôles natifs gardent leurs touches.
  `closeAfter(action)` : la modale se ferme et l'erreur s'affiche en `Notice`, au lieu de rester bloquée ouverte.
- `VueView` (`vue-view.ts`) : `show(Composant, () => props)` ; `PlayFileView` (`play-file-view.ts`) y ajoute le fichier
  de la pièce gardé dans l'état de l'onglet et le rafraîchissement quand un fichier de la pièce change. Ne pas
  nommer une méthode `load`, `unload` (cycle de vie de `Component`) ou `open` (ouverture de la `View`), ni un champ
  `scope` (celui de `View`).
- `LiveQuery` (`live-query.ts`) : données d'une vue rechargées à la demande ; seul le dernier chargement demandé est publié.

Contrat des composants : **données en props, événements émis** (`defineEmits`). La coquille passe `onConfirm`, `onCancel`…
dans les props : Vue les branche sur les événements. Seule exception, une fonction qui renvoie une valeur reste
une prop (`browse` de l'export, `render` de la relecture, qui écrit le rendu Markdown d'Obsidian dans l'élément donné).
- **Toute la logique vault/éditeur reste hors des composants** : services (`new-play.ts`, `new-scene.ts`), requêtes
  des vues (`stats-query.ts`, `presence-query.ts`, `version-query.ts`), commandes d'éditeur (`editor-commands.ts`).
- Règles de `vue-best-practices` : `<script setup lang="ts">`, `shallowRef` pour les valeurs simples, `computed` pour le dérivé,
  props déstructurées, `defineModel` pour les liaisons à double sens, `useTemplateRef`, pas de `v-if` avec `v-for`,
  pas de style en ligne (classes de `styles.css`, sauf valeurs calculées en `:style`).
- Composables dans `src/composables/` : `useAutofocus` (déclare le champ initial et la sélection, appliqués par `VueModal`),
  `layout-draft` (mise en page en cours de réglage, partagée par `provide`/`inject` avec les champs de la fenêtre
  d'export, `fields(...)` pour `v-model`), `useSavedLayouts`, `useGroupFilter` (filtre de groupe des vues, menu `GroupSelect.vue`).
- Shim TS pour les imports `.vue` : `src/shims-vue.d.ts`.
- Les composants réutilisent les classes CSS `theatre-*` de `styles.css` (pas de `<style>` SFC : Obsidian charge un seul `styles.css`).
- Fenêtres, une seule règle : titre = nom de la commande sans « … », bouton = son verbe, sans flèche ; boutons par
  `ModalButtons.vue` (classes d'Obsidian `modal-button-container`, `mod-cta`, `mod-cancel`) ; bouton désactivé tant que le
  formulaire est incomplet ; Entrée valide depuis tout champ ; libellés sans deux-points, champ facultatif marqué « (facultatif) ».
  Classes communes : `theatre-hint` (explication en texte courant), `theatre-path` (chasse fixe, réservée aux chemins),
  `theatre-choices` / `theatre-choice` (choix en boutons, `theatre-choice-name` pour un nom de personnage en capitales,
  `is-selected`), `theatre-input-name`, `theatre-input-path`. Un nom de personnage saisi passe en capitales par `nameKey()`.
- Exception : les listes de suggestion (`EditorSuggest`, `FuzzySuggestModal`) et l'onglet de
  réglages restent en API native d'Obsidian.

### Plugin, fonctionnalités et dépendances

- `main.ts` assemble : réglages, services partagés (`CharacterIndex`, `WritingTracker`, barre d'état, extensions d'éditeur),
  puis enregistre chaque **fonctionnalité** de `src/features/` (`Feature = (ctx) => void` : commandes, menus, vues,
  événements). Ajouter une fonctionnalité = un fichier et une ligne dans `FEATURES`.
- Les modules ne dépendent pas de la classe du plugin mais de `TheatreHost` (`host.ts`), et seulement de la part qu'ils
  utilisent (`Pick<TheatreHost, 'app' | 'settings'>`…). Le plugin implémente `TheatreHost`.
- Les identifiants de commande sont publics (raccourcis des utilisateurs) : `test/unit/plugin.test.ts` les fige.
- Une commande de la pièce n'est proposée que dans un fichier de pièce : `activePlayFile()` (`features/feature.ts`) : fichier d'un dossier
  annexe (fiche, carnet, `.base`, `.canvas` : remplacé par le fichier de la pièce s'il n'est pas du Markdown), note aux critères des documents
  de théâtre (`personnages:`, index de pièce, deux répliques), ou fichier de l'onglet actif d'une `PlayFileView` (`playFile()`).
  Seules les commandes qui écrivent au curseur restent liées à l'éditeur.

### Tests

- Vitest + Vue Test Utils, DOM simulé par happy-dom (`vitest.config.ts`, `test/setup.ts` ajoute les aides DOM d'Obsidian : `createEl`, `empty`, `toggle`…).
- `obsidian` est remplacé par un double (`test/obsidian/`) : coffre en mémoire `FakeApp.with({ chemin: texte })`
  (frontmatter et titres lus par `metadataCache`, `processFrontMatter`, renommages), espace de travail, `FakeEditor.at('ab|c')`.
- Tests de caractérisation : ils figent le comportement actuel. Un comportement discutable reste testé tel quel,
  marqué `// NOTE: comportement actuel discutable`, jusqu'à décision de le corriger.
- Composants testés par leur contrat public (props, texte, classes `theatre-*`, événements émis), jamais par leurs refs internes.
- La CI (`.github/workflows/tests.yml`) passe typecheck, tests et build à chaque push sur `main` et sur les PR ; la release les repasse avant de publier.

## Guide d'utilisation (`site/`)

Site HTML statique qui explique le plugin en condition réelle, captures à l'appui, en suivant la pièce de démonstration
« La Dernière Lumière ». **Toute modification visible par l'utilisateur (fonctionnalité ajoutée, changée ou retirée,
commande, raccourci, réglage, fenêtre, libellé) met le guide à jour dans le même lot**, comme le README :
- texte : le fragment du chapitre dans `site/src/pages/<chapitre>.html` (chapitres listés dans `PAGES` de
  `site/src/build.py`), et l'aide-mémoire `reference.html` (table des commandes, raccourcis, questions fréquentes) ;
  une nouvelle commande y est toujours ajoutée ; un nouveau chapitre = un fragment et une ligne dans `PAGES` ;
- captures : refaire celles que le changement rend fausses, en ajouter pour une nouvelle fenêtre ou vue ;
- `make site` régénère `site/*.html` : ne jamais modifier ces fichiers à la main (navigation, sommaire, tailles d'images
  sont générés). Une image se place par `{{img nom|légende|classe}}` (`narrow` pour une fenêtre, `page` pour une page
  imprimée) ; `make site` échoue si `site/img/nom.webp` manque.

Captures : `make site-shots` compile le plugin et lance un Obsidian **sans fenêtre** (ozone headless, flatpak), isolé dans
`~/.cache/theatre-site` (copie fraîche de `site/src/demo/`, jamais le coffre de l'utilisateur), piloté par le protocole de
débogage (port 9223). Puis `site/src/capture/obsidian.sh` : `eval '<js>'` (fonctions `__d` de `helpers.js` : `open`,
`cmd`, `cursorAt`, `top`, `fill`, `fields`…), `key Enter`, `type '**'` (vraies frappes, déclenchent les suggestions),
`click <sélecteur> [right]`, `shot <nom> [sélecteur|@x,y,l,h] [marge]` (capture ×2 convertie en `site/img/<nom>.webp`,
`SHOT_H=… ` pour une fenêtre plus haute) ; `make site-stop` pour finir. Pièges : avant d'ouvrir une modale, `__d.cmd()`
remet `activeWindow` sur la fenêtre principale (sinon la modale part dans une fenêtre fantôme) ; les réglages
d'Obsidian s'ouvrent en fenêtre séparée, d'où `app.setting.shouldUsePopout = () => false` ; les infobulles `title` ne
se capturent pas (décrire le message dans la légende). Les captures ne montrent aucun chemin ni nom réel : remplir les
champs d'emplacement avec un chemin fictif (`/home/camille/…`).
Pour l’instance de test Windows et les captures CDP utilisées sur cette machine, voir `README.md`, section « Développement → Guide et captures » : Obsidian de test avec un profil isolé et le port `9225`, instance headless de capture avec le port `9224`, et CDP via Node 24 dans Docker avec `--network host`. Ne pas utiliser l’instance visible pour de nouvelles captures si `Page.captureScreenshot` y bloque.

Les fichiers de `site/src/demo/` évoluent avec les captures (nouvelle scène, version…) : les y recopier si une capture
en dépend.

## Vocabulaire de l'interface

Les mêmes mots partout : commandes, fenêtres, vues, notifications, README et guide.
- **relations** : l'ensemble des liens et des rapports (matrice, carte, page Relations), jamais un lien ou un rapport précis ;
- **lien** : relation fixe, propriété de la fiche (`parents`, `enfants`, `conjoint`, `fratrie` ; `relations` s'affiche « Autres liens ») ;
- **rapport** : relation qui évolue ; **repère** : l'encadré `> [!rapport]` qui le note dans la scène (« Noter un rapport… ») ;
- **distribution** : la propriété `personnages:` de la pièce, rien d'autre ; le tableau Bases des fiches est le « tableau des fiches » ;
  qui joue quel rôle est la **répartition des rôles**, entre **comédiens** ; chaque page de répartition est une **hypothèse** ;
- **nom d'une commande** : celle qui ouvre une vue ou une page porte le nom de ce qu'elle ouvre, celui de son onglet
  (« Statistiques », « Relecture de la pièce ») ; le verbe est réservé à ce qui modifie (« Insérer une note », « Noter un rapport… ») ;
  « … » quand la commande demande encore quelque chose avant d'agir (fenêtre, liste de choix) ;
- **propriétés** (pas « en-tête » ni « frontmatter »), **coffre** (pas « vault »), **Shift** (comme l'affiche Obsidian, pas « Maj ») ;
- **répl.** pour abréger « réplique » ; apostrophe courbe (’) dans tout texte affiché.
- **notifications** : des phrases finies par un point, sans émoji ; nombres et pluriels par `plural()` / `count()` (`plural.ts`),
  jamais « (s) » ; un échec dit toujours « Action impossible : raison. » (`notifyFailure`, `attempt` de `ui/notify.ts`) :
  chaque commande asynchrone passe par `attempt`, chaque fenêtre par `closeAfter(action, …)`.

Dans les fichiers : encadré `[!rapport]`, rubrique `## Rapports` des fiches (rapports au lever du rideau) ; la propriété `relations` garde son nom. Les anciens `[!relation]` et `## Relations` ne sont plus lus.

## Format Markdown de la pièce

```markdown
---
personnages:
  - HAMLET, prince de Danemark
  - OPHÉLIE
---
# Titre de la pièce

## Acte I - Titre

### Scène 1 - Titre

**NOM DU PERSONNAGE :** Réplique du personnage.
Vers suivant de la même réplique.

*Didascalie entre italiques.*
```

- `**NOM :**` → réplique (le `:` est obligatoire, collé à `**`)
- ligne non vide juste sous une réplique → **suite** (`continuation`), un vers par ligne ;
  une didascalie collée à la réplique ne l'interrompt pas
- `*texte*` seul sur sa ligne → didascalie ; `*(à part)*` dans une réplique → didascalie en ligne
- `## ` → acte, `### ` → scène, `# ` → titre de la pièce
- Les fichiers de scène créés ou redécoupés avec cette version ne contiennent pas leur titre `###` : le nom du fichier le porte, et `sceneBlockWithMap()` le recrée à l’assemblage. Les anciens fichiers avec un titre sont toujours acceptés.
- `auteur:` (frontmatter) → auteur, sous le titre à l'export et dans les métadonnées ODT (le réglage « Auteur » n'est que la valeur proposée par « Nouvelle pièce »)
- `personnages:` (frontmatter) → distribution : liste (`- NOM, description`) ou table
  (`NOM: description`), lue par `parseCast()` ; dans `index.md` pour une pièce découpée.
  C'est la liste des rôles : une fiche y fait entrer son personnage (`createSheet` → `addToCast`), mais un petit rôle
  y figure sans fiche ; un nom qui parle hors distribution est proposé par notification (`cast-feature.ts`, `castProposals`)
- Le frontmatter est ignoré par `parseDocument()` ; les filets `---` sont des blocs `rule`

## Architecture des fichiers source

Les modules « purs » n'importent pas `obsidian` : ils se testent sous Node seul.

| Fichier | Rôle |
|---|---|
| `src/types.ts` | Types partagés : `Block`, `BlockType`, `TheatreSettings` |
| `src/host.ts` | `TheatreHost` : ce que le plugin met à disposition des modules |
| `src/parser.ts` | *Pur.* Regex de syntaxe, `classifyLine` (suites de réplique), `parseDocument`, frontmatter |
| `src/cast.ts` | *Pur.* Distribution (`parseCast`), prédiction du prochain interlocuteur, recherche, noms suspects, couleur |
| `src/stats.ts` | *Pur.* Mots prononcés, répliques par personnage, durée, scène sous le curseur |
| `src/numbering.ts` | *Pur.* Renumérotation des titres et des noms de scène (chiffres, romains, suffixes) |
| `src/index-content.ts` | *Pur.* Réécriture des listes de liens de `index.md` |
| `src/rename.ts` | *Pur.* Renommage d'un personnage dans un texte et dans la distribution |
| `src/lint.ts` | *Pur.* Répliques mal formées, messages des vérifications |
| `src/typography.ts` | *Pur.* Typographie française (export) |
| `src/plural.ts` | *Pur.* Nombres et pluriels de l'interface : `plural(n, 'réplique')`, `count(n)` (milliers séparés) |
| `src/script.ts` | *Pur.* La pièce à exporter (`buildScript`), commune aux exports ODT, PDF et EPUB ; `ExportOptions` ; texte d'un rôle (`roleScript`, répliques d'appel `cue`, `roleChoices`) |
| `src/layout.ts` | *Pur.* Mise en page : `LayoutOptions`, modèles (`LAYOUT_PRESETS`), `applyLayout` (répliques, didascalie d'ouverture, numérotation, acte et scène de chaque bloc), en-tête et pied (`bands`) |
| `src/layout-html.ts` | *Pur.* CSS et HTML de la mise en page, communs au PDF et aux aperçus de la fenêtre d'export (`previewHtml`) ; `laidToHtml` écrit un balisage valable en XHTML, repris par l'EPUB |
| `src/reading-view.ts` | *DOM.* Mise en forme du mode lecture (`formatReadingView`) : noms, couleurs, fiche au Ctrl+clic, didascalies |
| `src/reader-line-types.ts` | Contrats partagés des notes de ligne (`ReaderLine`, options et contextes) |
| `src/reader-line-matcher.ts` | *Pur.* Contextes Markdown et association conservative des lignes sources aux portions rendues |
| `src/reader-line-editor.ts` | *DOM.* Bouton +, sélecteur de type lisible et coloré, note existante, champ d’édition et commandes clavier d’une ligne |
| `src/reader-lines.ts` | *DOM.* Coordination du balisage et des modules de notes de ligne |
| `src/notes.ts` | *Pur.* Notes de l'auteur (`%% … %%`, encadrés `> [!…]`) : `stripNotes`, `stripNotesWithMap`, `findNotes`, `canSetLineNotes`, `setLineCalloutNote` pour les notes typées de la relecture |
| `src/presence.ts` | *Pur.* Scènes d'un fichier unique (`splitScenes`), grille de présence (`buildPresence`) |
| `src/groups.ts` | *Pur.* Groupes de personnages (propriété `groupe`) : `groupValue`, `groupBlocks` (ordre de la distribution, sans groupe à la fin), `groupHues` (une part du cercle des teintes par groupe, des teintes voisines pour ses membres) |
| `src/character-hues.ts` | Couleur de chaque personnage (`CharacterHues`, `host.hues`) : celle de son groupe, gardée par pièce pour l'éditeur, le mode lecture et l'autocomplétion ; `changed` quand une fiche ou la distribution change les couleurs ; `playGroupHues` pour les vues et la carte |
| `src/play-sheets.ts` | `playSheets` : les fiches personnages d'une pièce et leurs propriétés, lues une fois pour la présence, les relations et le panneau ; `sheetGroups` : le groupe de chacune |
| `src/stages.ts` | *Pur.* Didascalies employées dans la pièce et courantes, classement pour l'autocomplétion |
| `src/writing-log.ts` | *Pur.* Mots écrits par jour (`WritingTracker`), historique |
| `src/diff.ts` | *Pur.* Différence ligne à ligne (Myers) et regroupement avec contexte |
| `src/assembler.ts` | `resolvePlay` (situer un fichier dans sa pièce), scènes dans l'ordre, assemblage par scan physique, dossiers annexes, `editorContent`, `sceneBlockWithMap` pour relier le rendu aux lignes sources |
| `src/characters.ts` | `CharacterIndex` : personnages de toute la pièce, cache par fichier (mtime), contenu de l'éditeur en direct |
| `src/new-play.ts` / `src/new-scene.ts` | Création d'une pièce et d'une scène (Markdown du modèle, chemin libre, insertion après la scène active) |
| `src/stats-query.ts` / `src/presence-query.ts` / `src/version-query.ts` | Données des vues statistiques (temps de parole par groupe, et par comédien selon l'hypothèse choisie dans le panneau ou la page de répartition active), présence (avec le `group` de chaque personnage) et comparaison, calculées depuis le coffre |
| `src/notes-query.ts` / `src/notes-view.ts` | Notes de toute la pièce rangées par scène ; onglet « Notes de la pièce » (`NotesPanel.vue`) |
| `src/carnet.ts` | Carnet : genres de fiches (`CARNET_SHEETS`), modèles, création, page d'accueil `Carnet.md` (listes de liens par `rebuildIndex`) |
| `src/play-ops.ts` | Opérations sur le vault : `syncPlayIndex`, renumérotation des fichiers, `makeRoomAfter`, renommage |
| `src/editor/` | Extensions CodeMirror : décorations + vérifications, touche Entrée, guillemets, contexte « document de théâtre » |
| `src/editor-commands.ts` | Commandes d'édition : didascalie, scène numérotée, renumérotation, `replaceDocument` |
| `src/navigation.ts` | Scène suivante/précédente, « Aller à la scène » (`FuzzySuggestModal`) |
| `src/status-bar.ts` | Barre d'état (scène, répliques, durée, objectif d'écriture) ; alimente `WritingTracker` |
| `src/character-sheets.ts` | Fiches personnages : modèle (propriétés `personnage`, `âge`, `emploi`, `relations` ; bloc « Dans la pièce »), ouverture, création, `completeCharacterSheets`, choix du personnage |
| `src/character-presence.ts` | Ce que dit un personnage dans la pièce (`summarizeCharacter` : répliques, scènes, partenaires ; `loadCharacterPresence` depuis sa fiche) |
| `src/character-card.ts` | *Pur.* Panneau du personnage : `speakerAt` (réplique sous le curseur), `repliesIn` (répliques avec leur ligne), `characterCard` (fiche, présence, rapports en vigueur à la scène, répliques précédentes) |
| `src/character-panel-query.ts` / `src/character-panel-view.ts` | Contexte de la pièce pour le panneau (`loadPanelContext`) ; vue latérale `CharacterPanel.vue` qui suit le curseur par `editorActivity` |
| `src/signal.ts` | `Signal` : événement partagé sans dépendance (`host.editorActivity`, émis par l'extension d'éditeur à chaque frappe ou mouvement du curseur) |
| `src/character-block.ts` | Bloc ` ```theatre-personnage``` ` des fiches : `MarkdownRenderChild` montant `CharacterPresence.vue`, recalculé quand une scène change, sans écrire dans la fiche |
| `src/relations.ts` | *Pur.* Relations : repères `> [!rapport] A → B : nature` (`findRapportMarkers`, `rapportMarker`), liens fixes de la fiche (`LINK_KINDS`, `linkTargets`, `characterLinks`), rapports au lever du rideau (`initialRapports`), `rapportAt`, `timelineOf` |
| `src/relations-query.ts` | Relations d'une pièce (`buildRelations` sur la présence déjà calculée, `loadRelations`, `loadRelationMatrix`) : liens des fiches, rapports des fiches puis des scènes dans l'ordre, personnages muets signalés |
| `src/relation-ops.ts` | `addFixedLink` : lien écrit dans les deux fiches (`LINK_CHOICES`, propriété et sa réciproque) |
| `src/relations-page.ts` | *Pur.* Page « Relations » du carnet (liens, chronologie par paire) |
| `src/relation-matrix.ts` / `src/relation-canvas.ts` | *Purs.* Matrice au moment choisi (rapport, scènes partagées, répliques échangées), et entre groupes (`groupMatrix`, vue « Par groupe » de `GroupMatrix.vue`) ; données Canvas (positions conservées, liens réciproques fusionnés, cartes à la couleur du groupe) |
| `src/coherence.ts` | *Pur.* Signalements de cohérence (`checkCoherence`) : parenté (cycles, frère ou sœur d'un ancêtre, âges, conjoints de la famille), liens à sens unique (correction proposée), rapports jamais joués, muets, bascules sans rencontre, présence ; `stageMentions` |
| `src/coherence-query.ts` / `src/coherence-view.ts` | `buildCoherence` (vue, bloc de la fiche), `newKinshipErrors` (vérification avant « Ajouter un lien… ») ; onglet `CoherencePanel.vue` |
| `src/kinship.ts` / `src/breadcrumbs.ts` | *Purs.* Familles de la pièce (`families` : ancêtre et membres) ; réglages de Breadcrumbs pour la parenté (`missingKinship`, `addKinship`), bloc ` ```breadcrumbs``` ` de l'arbre |
| `src/breadcrumbs-bridge.ts` / `src/family-tree-page.ts` | Breadcrumbs s'il est activé (`breadcrumbsPlugin`), apprentissage des champs avec l'accord de l'auteur (`ConfirmModal`) ; page `Carnet/Arbre généalogique.md`, qui fait reconstruire le graphe de Breadcrumbs quand la parenté change |
| `src/carnet-sync.ts` | Pages générées du carnet (`Carnet.md`, `Relations.md`, `Relations.canvas`, arbre) et pages de répartition des rôles remises à jour quand la pièce change, seulement si elles existent ; branché sur `metadataCache.on('changed')` dans `carnet-feature.ts`, au calme |
| `src/relation-canvas-file.ts` / `src/relation-matrix-view.ts` | Écriture de `Carnet/Relations.canvas` (`updateRelationCanvas`, moment choisi retenu le temps de la session) ; vue `PlayFileView` de la matrice (`RelationMatrix.vue`) |
| `src/stage-suggest.ts` | Autocomplétion des didascalies (`*` en début de ligne, `*(` dans une réplique) |
| `src/rapport-input.ts` / `src/callout-suggest.ts` / `src/note-input.ts` | Autocomplétion des repères `> [!rapport] A → B : nature` et des encadrés de notes depuis `>` sur une ligne vide ou `> [`, sans suggestions concurrentes : analyse pure de la ligne (`rapportInputAt`, `calloutInputAt`, `rankCharacters`, `rankNatures`), puis `EditorSuggest` |
| `src/presence-view.ts` | Coquille `PlayFileView` du tableau de présence montant `PresenceTable.vue` |
| `src/casting.ts` | *Pur.* Répartition des rôles : `readCasting` (propriétés en capitales de la page = rôles), `analyseCasting` (par comédien : rôles, répliques, mots, scènes, conflits `together` / `quick-change` / `mention` d'après l'ordre des répliques et les didascalies), `issueMessage` |
| `src/cast-file.ts` | Distribution dans le coffre : `playCast`, `addToCast` (forme de la liste conservée, `addToCastValue`), `speakersOutsideCast` (noms à proposer d'un fichier de la pièce) |
| `src/casting-query.ts` / `src/casting-ops.ts` / `src/casting-view.ts` | Hypothèses (`castingPages` : pages `Carnet/Répartition des rôles*.md`), `loadCasting` sur la présence ; `assignRole` (ligne gardée à sa place, vide si aucun comédien), `copyCasting`, `renameRoleInCastings` (appelé par le renommage), `syncCastingPages` (une ligne vide par rôle de la distribution, appelé par `refreshCarnetPages`) ; onglet `PlayFileView` montant `RoleCasting.vue` (`CastingGrid.vue` : grille comédien × scène), hypothèse affichée gardée dans l'état de l'onglet (`page`) |
| `src/versions.ts` | Versions de la pièce : enregistrement, liste, texte courant (`currentPlayText`) |
| `src/version-view.ts` | Coquille `VueView` de comparaison montant `VersionDiff.vue` |
| `src/exporters.ts` | `ExportFormat`, `PlayWriter` (contrat commun des exports) |
| `src/export-context.ts` | `prepareExport()` : pièce à exporter, titre, distribution, dossier par défaut |
| `src/export-notice.ts` | Notification de fin d'export avec le bouton « Ouvrir » |
| `src/pdf-exporter.ts` | Export PDF : HTML + CSS d'impression, `printToPDF` dans une fenêtre Electron cachée |
| `src/pdf-paginate.ts` | Mise en pages du PDF exécutée dans la fenêtre cachée : coupures, scène sur nouvelle page, en-tête et pied, colonne de notes |
| `src/splitter.ts` | Découpe un fichier unique en arborescence dossiers/fichiers : `planSplit` (sans écrire), `splitConflicts` (fichiers qu'un nouveau découpage remplacerait, confirmés par l'auteur), `applySplit` (écrit, range les dossiers annexes `Pièce - …/` dans la pièce, réoriente le tableau des fiches) |
| `src/odt-exporter.ts` | Export ODT : `odtArchive()` (archive en mémoire) et `writeOdt()` (écriture sur le disque) |
| `src/odt/` | XML de l'ODT : `styles.ts` (styles de paragraphe), `page-styles.ts` (pages, en-têtes et pieds), `body.ts` (pièce mise en page), `package.ts` (manifeste, métadonnées, `content.xml`), `xml.ts` |
| `src/epub-exporter.ts` | Export EPUB 3 : `epubArchive()` (archive en mémoire, identifiant `bookId` stable pour un même titre et un même auteur) et `writeEpub()` |
| `src/epub/` | EPUB : `book.ts` (sections par acte et scène, `chapters` : un fichier par acte, et par scène si `sceneNewPage`, `toc`), `package.ts` (conteneur, OPF, `nav.xhtml`, `toc.ncx` pour les liseuses EPUB 2), `css.ts` (`epubCss` : tailles en em, retraits en proportion de la largeur) |
| `src/zip-writer.ts` | Générateur ZIP sans dépendance externe |
| `src/modals/` | Coquilles `VueModal`, une par fichier : insertion de réplique, export, nouvelle pièce, nouvelle scène, renommage, version, raccourcis ; `VaultFolderModal` (choix d'un dossier) |
| `src/components/*.vue` | UI Vue : `ModalButtons` (boutons de toutes les fenêtres), `RoleCasting` (`CastingGrid`), `ExportDialog` (coordonne `export/` : `ExportTarget`, `LayoutPicker`, `SaveLayoutForm`, `LayoutEditor` et ses `*Fieldset`, `ContentOptions` ; aperçus `LayoutPreview`), `InsertCharacter`, `NewPlay`, `NewScene`, `RenameCharacter`, `SaveVersion`, `Shortcuts`, `StatsPanel`, `PlayReader`, `PresenceTable`, `RelationMatrix` (`GroupMatrix` : vue par groupe), `VersionDiff` |
| `src/stats-view.ts` | Coquille `VueView` montant `StatsPanel.vue`, données par `LiveQuery` |
| `src/reader-view.ts` | Coquille `PlayFileView` « Relecture de la pièce » montant `PlayReader.vue` (rendu Markdown d'Obsidian, notes de ligne et mode « Aperçu sans notes » basé sur `stripNotes`) |
| `src/shims-vue.d.ts` | Déclaration de module `*.vue` pour TypeScript |
| `src/character-suggest.ts` | Autocomplétion des noms de personnages dans l'éditeur |
| `src/main.ts` | Point d'entrée : réglages, services partagés, enregistrement des fonctionnalités |
| `src/features/` | Fonctionnalités (`Feature`) : structure (pièce, scènes, renumérotation, découpage), répliques et personnages, fiches personnages enrichies, relations, navigation, notes, carnet, vues, versions, export, aide |
| `src/settings-tab.ts` | Onglet de réglages |
| `src/ui/` | Bases Vue des coquilles : `mountVue`, `VueModal`, `VueView`, `PlayFileView`, `LiveQuery`, `openAt` (un fichier dans l'onglet qui l'affiche, sinon un nouvel onglet, à une ligne au besoin), `openPlayView` (vue de la pièce : reprend l'onglet de la même vue pour la même pièce), dialogue natif d'enregistrement (`save-dialog.ts`), échecs signalés (`notify.ts`) |
| `src/composables/` | Composables Vue : `useAutofocus`, `layout-draft`, `useSavedLayouts` |
| `src/vault-path.ts` | Chemin absolu de la racine du coffre |
| `styles.css` | Styles des répliques, didascalies, éditeur, vérifications, modales, stats, relecture, présence, versions |

## Structure vault générée par le splitter

```
Titre de la pièce/
  index.md              ← UN seul index, à la racine (frontmatter + titre + liens)
  Acte I - Titre/
    Scène 1 - Nom.md
    Scène 2 - Nom.md
  Acte II - Titre/
    Scène 1 - Nom.md
  Personnages/          ← fiches (character-sheets.ts)
  Versions/             ← versions enregistrées (versions.ts)
  Carnet/               ← fiches de travail (carnet.ts) : Carnet.md, Lieux/, Accessoires/…, Répartition des rôles.md
```

Une pièce sans actes donne ses scènes directement à la racine du dossier. Dans une pièce avec actes, les fichiers à la racine sont les scènes d'avant le premier acte (le prologue) : `playSceneFiles()` et `assemblePlay()` les placent en tête. Un acte sans scènes garde son texte dans `Acte/index.md` (`## Titre` puis le texte), que l'assemblage reprend à sa place parmi les actes. Pour une pièce en un seul
fichier `Pièce.md`, les dossiers annexes sont `Pièce - Personnages/`, `Pièce - Versions/` et `Pièce - Carnet/` à côté
(`sideFolderPath`). Depuis un fichier d'un dossier annexe, `resolvePlayFrom()` retrouve la pièce (`sidePlay()` : null hors d'un dossier annexe).

Relations : les **liens** fixes sont des propriétés de la fiche (`parents`, `enfants`, `conjoint`, `fratrie`, `relations`) ; les **rapports** qui évoluent sont des encadrés `> [!rapport] A → B : nature` dans la scène où ils changent (encadrés, donc exclus de l'export), datés par leur place. Renommer un personnage renomme sa fiche (`renameCharacterSheet`, fusion si la cible existe), toujours les repères, et son rôle dans chaque répartition des rôles (`renameRoleInCastings`). Les commandes qui s'appuient sur un plugin du cœur (Bases, Canvas) passent par `corePluginEnabled()`, sur un plugin communautaire par une passerelle qui vérifie ce qu'il expose (`breadcrumbs-bridge.ts`) ; toucher aux réglages d'un autre plugin demande l'accord de l'auteur. `sortedSubfolders()` écarte ces dossiers : ils ne sont jamais lus comme des actes.

**Règle d'or** : l'assemblage (export ODT, stats, relecture, personnages…) se fait **toujours par scan physique** des dossiers, jamais en suivant les liens de `index.md`. Ajouter une scène = créer le fichier dans le bon dossier, c'est tout ; les liens de l'index ne servent qu'à la navigation et sont régénérés depuis le scan.

## Points d'attention importants

### Import de `Block`
`Block` est défini dans `types.ts`, pas dans `parser.ts`. Toujours :
```typescript
import type { Block } from './types';
import { parseDocument } from './parser';
```

### `resolvePlay(app, file)`, `resolvePlayFrom`, `playEntryFile`
Situe un fichier dans sa pièce (`root`, `castFile`, `files` dans l'ordre). Priorité :
1. fichier avec son propre titre `#` (hors `index.md`) → pièce en un seul fichier, même si son dossier contient d'autres pièces ;
2. `index.md` « de pièce » (titre `#` ou `personnages:`) dans le dossier parent, puis grand-parent (`indexed: true`) ;
3. sinon heuristique `looksLikePlayFolder()` (≥ 2 `.md` non-index, ou sous-dossiers), plafonnée à 300 fichiers.

Une fiche ou une page du carnet a son propre titre `#` : `resolvePlay` la prendrait pour une pièce sans scène. Tout ce qui peut
partir d'un fichier quelconque de la pièce (vues, requêtes, export, versions, commandes) passe par `resolvePlayFrom` (dossiers annexes
d'abord), et lit le fichier de la pièce par `playEntryFile` pour une pièce en un seul fichier. `resolvePlay` seul reste pour l'éditeur
(`isTheatreDoc`) et ce qui ne vise que les fichiers de scène (`speakersOutsideCast`).

### Documents de théâtre
Entrée, guillemets et vérifications ne s'appliquent qu'aux documents de théâtre (`isTheatreDoc`) :
`personnages:` dans le frontmatter, ≥ 2 répliques, ou scène d'une pièce indexée. La mise en forme
(décorations, post-processeur) s'applique à toute ligne `**NOM :**`, comme le mode lecture.

### index.md — structure attendue
```markdown
# Titre de la pièce

## Acte I - Titre

- [[Scène 1 - Nom]]
- [[Scène 2 - Nom]]

## Acte II - Titre

- [[Acte II - Titre/Scène 1 - Nom|Scène 1 - Nom]]
```

### `syncPlayIndex` (play-ops.ts)
Appelé après un découpage, une nouvelle scène et une renumérotation. Dans chaque section
`## Acte` (nom du dossier), remplace les lignes réduites à un lien vers une scène de la pièce
par la liste à jour, à la place de l'ancienne liste ; le reste de l'index est conservé. Section
absente → ajoutée en fin d'index. Liens au format choisi par l'utilisateur (`fileToLinktext`).

### Texte en cours d'édition
`editorContent(app, file)` lit l'éditeur ouvert (onglet actif d'abord, mode édition seulement : un
onglet en mode lecture peut garder un texte périmé), sinon on lit le disque. L'export et les versions font de même
(`prepareExport`, `currentPlayText`) : fichier seul lu dans l'éditeur, scènes d'une pièce découpée enregistrées
(`saveOpenViews`) avant l'assemblage, qui lit le disque. `CharacterIndex`,
la barre d'état et l'autocomplétion reçoivent directement le texte de l'éditeur actif.

### Renommage de fichiers de scène
`applySceneMoves` vérifie les collisions avant toute écriture, puis renomme en deux temps
(noms temporaires `~renumerotation-…`). `fileManager.renameFile` n'est utilisé que si
« Mettre à jour automatiquement les liens internes » est activé : sinon Obsidian ouvrirait une
confirmation par fichier, et on passe par `vault.rename` (l'index est régénéré de toute façon).

## Commandes disponibles

| ID | Raccourci | Description |
|---|---|---|
| `new-play` | — | Initialiser une nouvelle pièce (distribution écrite dans le frontmatter) |
| `new-scene` | — | Nouvelle scène, à la fin ou après la scène ouverte (fichier dans un sous-dossier) ; depuis l'index, une fiche, le carnet ou une vue d'une pièce découpée, dans le dossier de sa dernière scène (`newSceneFolder`) |
| `insert-character-line` | Mod+Shift+R | Insérer une réplique |
| `insert-stage-direction` | Mod+Shift+D | Insérer une didascalie |
| `insert-scene` | — | Insérer une scène numérotée au curseur |
| `renumber` | — | Renuméroter actes et scènes (titres, ou fichiers d'une pièce découpée) |
| `next-scene` / `previous-scene` | — | Scène suivante / précédente (édition et lecture) |
| `go-to-scene` | — | Aller à la scène… |
| `read-play` | — | Relecture de la pièce (`reader-view.ts`) |
| `rename-character` | — | Renommer un personnage dans toute la pièce (aussi au clic droit sur une réplique) |
| `character-sheet` | — | Fiche du personnage (aussi Ctrl/⌘+clic sur un nom et clic droit) |
| `complete-character-sheets` | — | Fiches manquantes au choix (`sheetPlan`, fenêtre `CreateSheets.vue` à cases, petits rôles décochables), bloc « Dans la pièce » ajouté aux anciennes |
| `character-panel` | — | Panneau latéral du personnage sous le curseur (`character-panel-view.ts`) |
| `add-link` / `mark-relation` | — | Lien fixe dans les deux fiches / « Noter un rapport… » : repère `[!rapport]` au curseur (`relation-feature.ts`) |
| `play-relations` / `relation-matrix` / `relation-canvas` | — | Page « Relations » du carnet / matrice avec curseur / carte Canvas (si Canvas est actif) |
| `open-distribution` | — | Tableau des fiches : `Carnet/Fiches personnages.base`, créé une fois (si Bases est actif) ; une `Distribution.base` déjà créée reste celle qu'on ouvre |
| `play-coherence` | — | Onglet « Cohérence de la pièce » (`coherence-view.ts`) |
| `family-tree` | — | `Carnet/Arbre généalogique.md`, arbres dessinés par Breadcrumbs (si ce plugin communautaire est actif) |
| `presence-table` | — | Tableau de présence (`presence-view.ts`) |
| `role-casting` | — | Répartition des rôles entre comédiens : conflits de présence, chiffres par comédien (`casting-view.ts`) |
| `save-version` / `compare-version` | — | Enregistrer une version / comparer avec une version (`version-view.ts`) |
| `insert-note` / `play-notes` | Mod+Alt+N pour `insert-note` / — | Insérer une note non exportée / onglet « Notes de la pièce » (`notes-view.ts`) |
| `new-carnet-sheet` / `open-carnet` | — | Nouvelle fiche, personnage compris (`SHEET_CHOICES`) / page d'accueil du carnet (`carnet.ts`) |
| `refresh-carnet` | — | Régénère aussitôt les pages du carnet (`refreshCarnetPages(…, true)` : accueil créé s'il manque) |
| `show-stats` | — | Panneau latéral des statistiques |
| `split-into-files` | — | Découper la pièce en dossiers/fichiers |
| `export-odt` / `export-pdf` / `export-epub` | — | Exporter en ODT / en PDF / en EPUB |
| `export-role` | — | Export PDF du texte d'un rôle, le personnage sous le curseur choisi d'avance |
| `show-shortcuts` | — | Fenêtre des raccourcis : aides à la saisie, puis les commandes enregistrées du plugin et leurs raccourcis (`pluginCommands`), sans liste à tenir à jour |

## Export ODT, PDF et EPUB

- `prepareExport()` (`export-context.ts`) s'appuie sur `resolvePlay()` : pièce découpée assemblée par `assemblePlay()`, sinon le fichier seul ; la distribution vient du `castFile`
- Ce qui n'est jamais exporté : les dossiers annexes (Personnages, Versions, Carnet), le frontmatter, les notes (`stripNotes()` en tête de `buildScript()` et de `characterStats()`), les fichiers `export: false` (`isOutOfPlay()`, écartés de `resolvePlay().files` et de `assemblePlay()`)
- `buildScript()` (`script.ts`) produit la pièce ; `applyLayout()` (`layout.ts`) la met en forme selon `LayoutOptions` (`ExportOptions.layout`) ; l'ODT la traduit en XML, le PDF et l'EPUB en HTML (`layout-html.ts`)
- Mises en page : un modèle n'est qu'un jeu de `LayoutOptions` (`LAYOUT_PRESETS`) ; la fenêtre reconnaît le modèle par `presetOf()`, sinon « personnalisée ». Modèles de l'utilisateur dans `settings.savedLayouts` (`SavedLayout`), changés en cartes par `savedPresets()`, émis par la fenêtre (`saveLayouts`) et enregistrés aussitôt, même si l'export est annulé ; nom unique sans casse, ceux des modèles fournis réservés. Dernière mise en page retenue dans `settings.exportLayout`, complétée par `normalizeLayout()`, et le choix des personnages présents dans `settings.exportSceneCast` (null : celui du modèle) ; ce choix compte pour reconnaître un modèle. Le texte des didascalies reste brut dans `buildScript` : les parenthèses sont ajoutées par `stageText()` selon le réglage
- Aperçus de la fenêtre : `previewHtml()` rend un extrait fixe avec la CSS du PDF, préfixée par une classe propre à chaque aperçu (`layoutCss(o, scope)`), injectée par `v-html` et réduite par `zoom`
- PDF : HTML écrit dans un fichier temporaire (une URL `data:` serait trop longue), chargé dans une `BrowserWindow` cachée (`@electron/remote`), mis en pages par `paginate()` (`pdf-paginate.ts`, exécuté dans la fenêtre via `toString()`), puis `printToPDF`. Chromium ne gère pas `string-set` : c'est cette pagination maison qui écrit en-tête et pied (`bands()`) sur chaque page ; elle coupe les répliques entre deux mots ou deux vers et garde nom de personnage et titres avec ce qui suit
- En-tête et pied : la page de titre n'en a pas, la page qui ouvre un acte n'a que son numéro (`openingBand()`). En ODT, actes et scènes sont des `text:h` de niveaux 1 et 2 et l'en-tête porte des champs `text:chapter` ; pages maîtresses `TheatreFirst` (titre) et `TheatreOpening` (acte), appliquées par les styles automatiques `TheatreTitlePage` et `TheatreActPage` de `content.xml` (LibreOffice ignore `master-page-name` sur un style commun). Le numéro acte-scène-page n'existe qu'en PDF
- Styles ODT générés depuis `LayoutOptions` : `TheatreTitle`, `TheatreAct`, `TheatreScene` / `TheatreSceneAfterAct`, `TheatreSceneCast`, `TheatreCharacter` (`…Numbered` : numéro en retrait négatif), `TheatreAside`, `TheatreDialogue`, `TheatreVerse` (numéro de vers sur tabulation droite), `TheatreReply` (nom en tête de réplique), `TheatreCue` (réplique d'appel du texte d'un rôle), `TheatreStage`, `TheatreText`, et les styles de texte `TheatreName`, `TheatreNumber`, `TheatreEmphasis`, `TheatreStrong`
- Réplique : nom (`TheatreCharacter`) puis texte (`TheatreDialogue`, ou `TheatreVerse` dès deux vers), ou un seul paragraphe `TheatreReply` quand le nom est en tête de réplique ; les vers sont joints par `<text:line-break/>`
- Typographie française optionnelle (`frenchTypography`), appliquée avant l'échappement XML
- Écriture via `fs.writeFileSync` (chemin absolu système, pas chemin vault)
- EPUB (`epub-exporter.ts`, `src/epub/`) : EPUB 3 avec `toc.ncx` en plus, `mimetype` en tête non compressé comme l'ODT ; XHTML de `laidToHtml(items, o, false)` (sans les attributs de place du PDF) rangé en `<section>` par acte et scène, que la table des matières vise. La fenêtre retire les réglages de page (format, marges, taille, colonne de notes, en-tête, pied, numéro), et l'aperçu ses bandes
- Fin d'export : `exportDoneNotice()` (`export-notice.ts`), notification avec un bouton « Ouvrir » (`shell.openPath` d'Electron, application par défaut du système)
- Dialog natif Electron (`showSaveDialog`) avec fallback vers le sélecteur de dossier vault
