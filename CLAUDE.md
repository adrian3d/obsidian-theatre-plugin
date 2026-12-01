# Théâtre Writer — Plugin Obsidian

Plugin Obsidian pour l'écriture de pièces de théâtre en Markdown étendu.

## Stack

- TypeScript + esbuild (`esbuild.config.mjs`)
- `isDesktopOnly: true` — utilise Node.js (`zlib`, `fs`, `path`) + Electron
- **Vue 3** (SFC `.vue`) pour l'UI — compilé par `unplugin-vue` dans esbuild. Forcé en
  build *runtime-only* (`alias: { vue: 'vue/dist/vue.runtime.esm-bundler.js' }`) car les
  templates sont pré-compilés ; ne PAS mettre `vue` dans `external`. ZIP/ODT toujours
  écrits à la main (pas de dépendance tierce pour la logique).
- npm tourne **uniquement dans Docker** (`compose.yaml`, piloté par le `Makefile`) : `make build`,
  `make dev` (watch), `make typecheck`, `make npm c="…"`. Ne pas lancer `npm`/`npx` sur l'hôte.
- Release : `make release V=patch|minor|major` puis `git push --follow-tags` ; la CI
  (`.github/workflows/release.yml`) publie `main.js`, `manifest.json`, `styles.css` en brouillon.
  `main.js` n'est pas versionné.

### Pattern d'intégration Vue

Les modales (`Modal`) et la vue stats (`ItemView`) restent des **coquilles natives
Obsidian** qui montent un mini-app Vue dans leur cycle de vie :
- `onOpen()` : `this.vueApp = createApp(Composant, props); this.vueApp.mount(this.contentEl)`
- `onClose()` : `this.vueApp?.unmount()` **obligatoire** (sinon fuite mémoire), puis `contentEl.empty()`
- Les props passent `app`/`plugin` + callbacks (`onConfirm`, `onCancel`, `onSelect`). **Toute
  la logique vault/éditeur reste dans la coquille** (`.ts`), pas dans le composant `.vue`.
- `StatsPanel.vue` expose `refresh()` via `defineExpose` ; la coquille garde la référence
  `vm` du `mount()` pour que `main.ts` puisse rafraîchir sur `active-leaf-change`.
- Shim TS pour les imports `.vue` : `src/shims-vue.d.ts`.
- Les composants réutilisent les classes CSS `theatre-*` de `styles.css` (pas de `<style>` SFC).

## Format Markdown de la pièce

```markdown
# Titre de la pièce

## Acte I - Titre

### Scène 1 - Titre

**NOM DU PERSONNAGE :** Réplique du personnage.

*Didascalie entre italiques.*
```

- `**NOM :**` → réplique (le `:` est obligatoire, collé à `**`)
- `*texte*` seul sur sa ligne → didascalie
- `## ` → acte, `### ` → scène, `# ` → titre de la pièce

## Architecture des fichiers source

| Fichier | Rôle |
|---|---|
| `src/types.ts` | Types partagés : `Block`, `BlockType`, `TheatreSettings` |
| `src/parser.ts` | Parse le Markdown → `Block[]` ; exports : `parseDocument`, `extractCharacters`, `countCharacterLines` |
| `src/assembler.ts` | Reconstruit une pièce depuis un dossier (scan physique, jamais via les liens index.md) |
| `src/splitter.ts` | Découpe un fichier unique en arborescence dossiers/fichiers |
| `src/odt-exporter.ts` | Export ODT (XML + ZIP manuel) |
| `src/zip-writer.ts` | Générateur ZIP sans dépendance externe |
| `src/modals.ts` | Coquilles `Modal` (InsertCharacter, ExportOdt, NewPlay, NewScene, Shortcuts) montant les composants Vue ; conserve la logique vault/éditeur |
| `src/components/*.vue` | UI Vue : `ExportOdt`, `InsertCharacter`, `NewPlay`, `NewScene`, `Shortcuts`, `StatsPanel` |
| `src/stats-view.ts` | Coquille `ItemView` montant `StatsPanel.vue` |
| `src/shims-vue.d.ts` | Déclaration de module `*.vue` pour TypeScript |
| `src/character-suggest.ts` | Autocomplétion des noms de personnages dans l'éditeur |
| `src/main.ts` | Point d'entrée du plugin : commandes, menus, post-processeur Markdown |
| `styles.css` | Styles des répliques, didascalies, modales, stats |

## Structure vault générée par le splitter

```
Titre de la pièce/
  index.md              ← UN seul index, à la racine
  Acte I - Titre/
    Scène 1 - Nom.md
    Scène 2 - Nom.md
  Acte II - Titre/
    Scène 1 - Nom.md
```

**Règle d'or** : l'assemblage (export ODT, stats…) se fait **toujours par scan physique** des dossiers, jamais en suivant les liens de `index.md`. Ajouter une scène = créer le fichier dans le bon dossier, c'est tout.

## Points d'attention importants

### Import de `Block`
`Block` est défini dans `types.ts`, pas dans `parser.ts`. Toujours :
```typescript
import type { Block } from './types';
import { parseDocument } from './parser';
```

### `findPlayRoot(app, file)`
Remonte jusqu'à 2 niveaux. Priorité : présence d'un `index.md` → sinon `looksLikePlayFolder()` (≥ 2 `.md` non-index, ou sous-dossiers).

### index.md — structure attendue
```markdown
# Titre de la pièce

## Acte I - Titre

- [[Acte I - Titre/Scène 1 - Nom|Scène 1 - Nom]]
- [[Acte I - Titre/Scène 2 - Nom|Scène 2 - Nom]]

## Acte II - Titre

- [[Acte II - Titre/Scène 1 - Nom|Scène 1 - Nom]]
```

### `updatePlayIndex` dans `NewSceneModal`
Insère le lien wiki dans la bonne section `## ActName` de l'index.md.
Logique : `actStart` (ligne du heading) séparé de `insertAt` (dernière ligne `- [[` de la section, ou `actStart` si aucune). Le `else` (ajout de `## ActName`) ne s'exécute que si le heading est **absent** de l'index.

## Commandes disponibles

| ID | Raccourci | Description |
|---|---|---|
| `new-play` | — | Initialiser une nouvelle pièce |
| `new-scene` | — | Nouvelle scène (disponible si fichier dans un sous-dossier) |
| `insert-character-line` | Ctrl+Shift+R | Insérer une réplique |
| `insert-stage-direction` | Ctrl+Shift+D | Insérer une didascalie |
| `show-stats` | — | Afficher le panneau statistiques |
| `split-into-files` | — | Découper la pièce en dossiers/fichiers |
| `export-odt` | — | Exporter en ODT |

## ODT Export

- `prepareExport()` appelle `tryAssembleFullPlay()` pour assembler toute la pièce
- Styles ODT : `TheatreTitle`, `TheatreAct` (saut de page avant), `TheatreScene`, `TheatreCharacter`, `TheatreDialogue`, `TheatreStage`, `TheatreText`
- Les répliques sont divisées en deux paragraphes : `TheatreCharacter` (nom) + `TheatreDialogue` (texte)
- Export via `fs.writeFileSync` (chemin absolu système, pas chemin vault)
- Dialog natif Electron (`showSaveDialog`) avec fallback vers le sélecteur de dossier vault
