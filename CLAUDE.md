# Théâtre Writer — Plugin Obsidian

Plugin Obsidian pour l'écriture de pièces de théâtre en Markdown étendu.

## Stack

- TypeScript + esbuild (`esbuild.config.mjs`)
- `isDesktopOnly: true` — utilise Node.js (`zlib`, `fs`, `path`) + Electron
- **Vue 3** (SFC `.vue`) pour l'UI — compilé par `unplugin-vue` dans esbuild. Forcé en
  build *runtime-only* (`alias: { vue: 'vue/dist/vue.runtime.esm-bundler.js' }`) car les
  templates sont pré-compilés ; ne PAS mettre `vue` dans `external`. ZIP/ODT toujours
  écrits à la main (pas de dépendance tierce pour la logique).
- **CodeMirror 6** pour l'éditeur (`src/editor/`) : `@codemirror/state` et `@codemirror/view`
  sont fournis par Obsidian (marqués `external`), jamais embarqués.
- npm tourne **uniquement dans Docker** (`compose.yaml`, piloté par le `Makefile`) : `make build`,
  `make dev` (watch), `make typecheck`, `make npm c="…"`. Ne pas lancer `npm`/`npx` sur l'hôte.
  `make typecheck` ne vérifie pas les `.vue` (pas de `vue-tsc` dans le projet).
- Release : `make release V=patch|minor|major` puis `git push --follow-tags` ; la CI
  (`.github/workflows/release.yml`) publie `main.js`, `manifest.json`, `styles.css` en brouillon.
  `main.js` n'est pas versionné. `minAppVersion` 1.4.4 (requis par `processFrontMatter`).

### Pattern d'intégration Vue

Les modales (`Modal`) et les vues (`ItemView` : stats, relecture, présence, comparaison de versions) restent des **coquilles natives
Obsidian** qui montent un mini-app Vue dans leur cycle de vie :
- `onOpen()` : `this.vueApp = createApp(Composant, props); this.vueApp.mount(this.contentEl)`
- `onClose()` : `this.vueApp?.unmount()` **obligatoire** (sinon fuite mémoire), puis `contentEl.empty()`
- Les props passent des données + callbacks (`onConfirm`, `onCancel`, `onSelect`, `load`, `render`).
  **Toute la logique vault/éditeur reste dans la coquille** (`.ts`), pas dans le composant `.vue` :
  `StatsPanel.vue`, `PresenceTable.vue` et `VersionDiff.vue` reçoivent `load()` (calcul dans la coquille),
  `PlayReader.vue` reçoit `render(el)` (rendu Markdown dans `reader-view.ts`).
- Les modales qui écrivent dans le vault confirment via `closeAfter()` : la modale se ferme
  et l'erreur s'affiche en `Notice`, au lieu de rester ouverte et bloquée.
- `StatsPanel.vue`, `PlayReader.vue` et `PresenceTable.vue` exposent `refresh()` via `defineExpose` ;
  la coquille garde la référence `vm` du `mount()`.
- Shim TS pour les imports `.vue` : `src/shims-vue.d.ts`.
- Les composants réutilisent les classes CSS `theatre-*` de `styles.css` (pas de `<style>` SFC).
- Exception : les listes de suggestion (`EditorSuggest`, `FuzzySuggestModal`) et l'onglet de
  réglages restent en API native d'Obsidian.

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
- `personnages:` (frontmatter) → distribution : liste (`- NOM, description`) ou table
  (`NOM: description`), lue par `parseCast()` ; dans `index.md` pour une pièce découpée
- Le frontmatter est ignoré par `parseDocument()` ; les filets `---` sont des blocs `rule`

## Architecture des fichiers source

Les modules « purs » n'importent pas `obsidian` : ils se testent sous Node seul.

| Fichier | Rôle |
|---|---|
| `src/types.ts` | Types partagés : `Block`, `BlockType`, `TheatreSettings` |
| `src/parser.ts` | *Pur.* Regex de syntaxe, `classifyLine` (suites de réplique), `parseDocument`, frontmatter |
| `src/cast.ts` | *Pur.* Distribution (`parseCast`), prédiction du prochain interlocuteur, recherche, noms suspects, couleur |
| `src/stats.ts` | *Pur.* Mots prononcés, répliques par personnage, durée, scène sous le curseur |
| `src/numbering.ts` | *Pur.* Renumérotation des titres et des noms de scène (chiffres, romains, suffixes) |
| `src/index-content.ts` | *Pur.* Réécriture des listes de liens de `index.md` |
| `src/rename.ts` | *Pur.* Renommage d'un personnage dans un texte et dans la distribution |
| `src/lint.ts` | *Pur.* Répliques mal formées, messages des vérifications |
| `src/typography.ts` | *Pur.* Typographie française (export) |
| `src/script.ts` | *Pur.* La pièce à exporter (`buildScript`), commune aux exports ODT et PDF ; `ExportOptions` |
| `src/layout.ts` | *Pur.* Mise en page : `LayoutOptions`, modèles (`LAYOUT_PRESETS`), `applyLayout` (répliques, didascalie d'ouverture, numérotation, acte et scène de chaque bloc), en-tête et pied (`bands`) |
| `src/layout-html.ts` | *Pur.* CSS et HTML de la mise en page, communs au PDF et aux aperçus de la fenêtre d'export (`previewHtml`) |
| `src/presence.ts` | *Pur.* Scènes d'un fichier unique (`splitScenes`), grille de présence (`buildPresence`) |
| `src/stages.ts` | *Pur.* Didascalies employées dans la pièce et courantes, classement pour l'autocomplétion |
| `src/writing-log.ts` | *Pur.* Mots écrits par jour (`WritingTracker`), historique |
| `src/diff.ts` | *Pur.* Différence ligne à ligne (Myers) et regroupement avec contexte |
| `src/assembler.ts` | `resolvePlay` (situer un fichier dans sa pièce), scènes dans l'ordre, assemblage par scan physique, dossiers annexes, `editorContent` |
| `src/characters.ts` | `CharacterIndex` : personnages de toute la pièce, cache par fichier (mtime), contenu de l'éditeur en direct |
| `src/play-ops.ts` | Opérations sur le vault : `syncPlayIndex`, renumérotation des fichiers, `makeRoomAfter`, renommage |
| `src/editor/` | Extensions CodeMirror : décorations + vérifications, touche Entrée, guillemets, contexte « document de théâtre » |
| `src/editor-commands.ts` | Commandes d'édition : didascalie, scène numérotée, renumérotation, `replaceDocument` |
| `src/navigation.ts` | Scène suivante/précédente, « Aller à la scène » (`FuzzySuggestModal`) |
| `src/status-bar.ts` | Barre d'état (scène, répliques, durée, objectif d'écriture) ; alimente `WritingTracker` |
| `src/character-sheets.ts` | Fiches personnages : ouverture, création depuis un modèle, choix du personnage |
| `src/stage-suggest.ts` | Autocomplétion des didascalies (`*` en début de ligne, `*(` dans une réplique) |
| `src/presence-view.ts` | Coquille `ItemView` du tableau de présence montant `PresenceTable.vue` |
| `src/versions.ts` | Versions de la pièce : enregistrement, liste, texte courant (`currentPlayText`) |
| `src/version-view.ts` | Coquille `ItemView` de comparaison montant `VersionDiff.vue` |
| `src/export-context.ts` | `prepareExport()` : pièce à exporter, titre, distribution, dossier par défaut |
| `src/export-notice.ts` | Notification de fin d'export avec le bouton « Ouvrir » |
| `src/pdf-exporter.ts` | Export PDF : HTML + CSS d'impression, `printToPDF` dans une fenêtre Electron cachée |
| `src/pdf-paginate.ts` | Mise en pages du PDF exécutée dans la fenêtre cachée : coupures, scène sur nouvelle page, en-tête et pied, colonne de notes |
| `src/splitter.ts` | Découpe un fichier unique en arborescence dossiers/fichiers |
| `src/odt-exporter.ts` | Export ODT (XML + ZIP manuel) |
| `src/zip-writer.ts` | Générateur ZIP sans dépendance externe |
| `src/modals.ts` | Coquilles `Modal` (InsertCharacter, Export ODT/PDF, NewPlay, NewScene, RenameCharacter, SaveVersion, Shortcuts) montant les composants Vue ; conserve la logique vault/éditeur |
| `src/components/*.vue` | UI Vue : `ExportDialog` (et ses aperçus `LayoutPreview`), `InsertCharacter`, `NewPlay`, `NewScene`, `RenameCharacter`, `SaveVersion`, `Shortcuts`, `StatsPanel`, `PlayReader`, `PresenceTable`, `VersionDiff` |
| `src/stats-view.ts` | Coquille `ItemView` montant `StatsPanel.vue` |
| `src/reader-view.ts` | Coquille `ItemView` « Relire la pièce entière » montant `PlayReader.vue` |
| `src/shims-vue.d.ts` | Déclaration de module `*.vue` pour TypeScript |
| `src/character-suggest.ts` | Autocomplétion des noms de personnages dans l'éditeur |
| `src/main.ts` | Point d'entrée du plugin : commandes, menus, post-processeur Markdown, réglages |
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
```

Une pièce sans actes donne ses scènes directement à la racine du dossier. Pour une pièce en un seul
fichier `Pièce.md`, les dossiers annexes sont `Pièce - Personnages/` et `Pièce - Versions/` à côté
(`sideFolderPath`). `sortedSubfolders()` écarte ces dossiers : ils ne sont jamais lus comme des actes.

**Règle d'or** : l'assemblage (export ODT, stats, relecture, personnages…) se fait **toujours par scan physique** des dossiers, jamais en suivant les liens de `index.md`. Ajouter une scène = créer le fichier dans le bon dossier, c'est tout ; les liens de l'index ne servent qu'à la navigation et sont régénérés depuis le scan.

## Points d'attention importants

### Import de `Block`
`Block` est défini dans `types.ts`, pas dans `parser.ts`. Toujours :
```typescript
import type { Block } from './types';
import { parseDocument } from './parser';
```

### `resolvePlay(app, file)`
Situe un fichier dans sa pièce (`root`, `castFile`, `files` dans l'ordre). Priorité :
1. fichier avec son propre titre `#` (hors `index.md`) → pièce en un seul fichier, même si son dossier contient d'autres pièces ;
2. `index.md` « de pièce » (titre `#` ou `personnages:`) dans le dossier parent, puis grand-parent (`indexed: true`) ;
3. sinon heuristique `looksLikePlayFolder()` (≥ 2 `.md` non-index, ou sous-dossiers), plafonnée à 300 fichiers.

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
onglet en mode lecture peut garder un texte périmé), sinon on lit le disque. `CharacterIndex`,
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
| `new-scene` | — | Nouvelle scène, à la fin ou après la scène ouverte (disponible si fichier dans un sous-dossier) |
| `insert-character-line` | Mod+Shift+R | Insérer une réplique |
| `insert-stage-direction` | Mod+Shift+D | Insérer une didascalie |
| `insert-scene` | — | Insérer une scène numérotée au curseur |
| `renumber` | — | Renuméroter actes et scènes (titres, ou fichiers d'une pièce découpée) |
| `next-scene` / `previous-scene` | — | Scène suivante / précédente (édition et lecture) |
| `go-to-scene` | — | Aller à la scène… |
| `read-play` | — | Relire la pièce entière (`reader-view.ts`) |
| `rename-character` | — | Renommer un personnage dans toute la pièce (aussi au clic droit sur une réplique) |
| `character-sheet` | — | Fiche du personnage (aussi Ctrl/⌘+clic sur un nom et clic droit) |
| `presence-table` | — | Tableau de présence (`presence-view.ts`) |
| `save-version` / `compare-version` | — | Enregistrer une version / comparer avec une version (`version-view.ts`) |
| `show-stats` | — | Afficher le panneau statistiques |
| `split-into-files` | — | Découper la pièce en dossiers/fichiers |
| `export-odt` / `export-pdf` | — | Exporter en ODT / en PDF |
| `show-shortcuts` | — | Afficher les raccourcis |

## Export ODT et PDF

- `prepareExport()` (`export-context.ts`) s'appuie sur `resolvePlay()` : pièce découpée assemblée par `assemblePlay()`, sinon le fichier seul ; la distribution vient du `castFile`
- `buildScript()` (`script.ts`) produit la pièce ; `applyLayout()` (`layout.ts`) la met en forme selon `LayoutOptions` (`ExportOptions.layout`) ; l'ODT la traduit en XML, le PDF en HTML (`layout-html.ts`)
- Mises en page : un modèle n'est qu'un jeu de `LayoutOptions` (`LAYOUT_PRESETS`) ; la fenêtre reconnaît le modèle par `presetOf()`, sinon « personnalisée ». Modèles de l'utilisateur dans `settings.savedLayouts` (`SavedLayout`), changés en cartes par `savedPresets()`, enregistrés dès la fenêtre (`onSaveLayouts`), même si l'export est annulé ; nom unique sans casse, ceux des modèles fournis réservés. Dernière mise en page retenue dans `settings.exportLayout`, complétée par `normalizeLayout()`. Le texte des didascalies reste brut dans `buildScript` : les parenthèses sont ajoutées par `stageText()` selon le réglage
- Aperçus de la fenêtre : `previewHtml()` rend un extrait fixe avec la CSS du PDF, préfixée par une classe propre à chaque aperçu (`layoutCss(o, scope)`), injectée par `v-html` et réduite par `zoom`
- PDF : HTML écrit dans un fichier temporaire (une URL `data:` serait trop longue), chargé dans une `BrowserWindow` cachée (`@electron/remote`), mis en pages par `paginate()` (`pdf-paginate.ts`, exécuté dans la fenêtre via `toString()`), puis `printToPDF`. Chromium ne gère pas `string-set` : c'est cette pagination maison qui écrit en-tête et pied (`bands()`) sur chaque page ; elle coupe les répliques entre deux mots ou deux vers et garde nom de personnage et titres avec ce qui suit
- En-tête et pied : la page de titre n'en a pas, la page qui ouvre un acte n'a que son numéro (`openingBand()`). En ODT, actes et scènes sont des `text:h` de niveaux 1 et 2 et l'en-tête porte des champs `text:chapter` ; pages maîtresses `TheatreFirst` (titre) et `TheatreOpening` (acte), appliquées par les styles automatiques `TheatreTitlePage` et `TheatreActPage` de `content.xml` (LibreOffice ignore `master-page-name` sur un style commun). Le numéro acte-scène-page n'existe qu'en PDF
- Styles ODT générés depuis `LayoutOptions` : `TheatreTitle`, `TheatreAct`, `TheatreScene` / `TheatreSceneAfterAct`, `TheatreSceneCast`, `TheatreCharacter` (`…Numbered` : numéro en retrait négatif), `TheatreAside`, `TheatreDialogue`, `TheatreVerse` (numéro de vers sur tabulation droite), `TheatreReply` (nom en tête de réplique), `TheatreStage`, `TheatreText`, et les styles de texte `TheatreName`, `TheatreNumber`, `TheatreEmphasis`, `TheatreStrong`
- Réplique : nom (`TheatreCharacter`) puis texte (`TheatreDialogue`, ou `TheatreVerse` dès deux vers), ou un seul paragraphe `TheatreReply` quand le nom est en tête de réplique ; les vers sont joints par `<text:line-break/>`
- Typographie française optionnelle (`frenchTypography`), appliquée avant l'échappement XML
- Écriture via `fs.writeFileSync` (chemin absolu système, pas chemin vault)
- Fin d'export : `exportDoneNotice()` (`export-notice.ts`), notification avec un bouton « Ouvrir » (`shell.openPath` d'Electron, application par défaut du système)
- Dialog natif Electron (`showSaveDialog`) avec fallback vers le sélecteur de dossier vault
