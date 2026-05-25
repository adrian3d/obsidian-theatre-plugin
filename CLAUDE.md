# Théâtre Writer — Plugin Obsidian

Plugin Obsidian pour l'écriture de pièces de théâtre en Markdown étendu.

## Stack

- TypeScript + esbuild (`esbuild.config.mjs`)
- `isDesktopOnly: true` — utilise Node.js (`zlib`, `fs`, `path`) + Electron
- Pas de dépendances npm tierces (ZIP/ODT écrit manuellement)
- Build : `npm run build` (ou `npm run dev` pour le mode watch)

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
| `src/modals.ts` | Toutes les modales : InsertCharacter, ExportOdt, NewPlay, NewScene |
| `src/stats-view.ts` | Panneau latéral des statistiques par personnage |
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
