# 🎭 Théâtre Writer — Plugin Obsidian

Plugin pour faciliter l'écriture de pièces de théâtre dans Obsidian.

---

## Format d'écriture

Le plugin utilise du **Markdown étendu** :

```markdown
# Roméo et Juliette

## Acte I — La rencontre

### Scène 1 — La place publique

*La place principale de Vérone. Des citoyens se promènent.*

**ROMÉO :** Je n'ai jamais vu beauté pareille à cette nuit.

**JULIETTE :** Romeo, Romeo, pourquoi es-tu Roméo ?

*Elle s'approche du balcon.*

**ROMÉO :** Par quel autre nom appelle-t-on une rose ?
```

| Élément       | Syntaxe              | Résultat            |
|---------------|----------------------|---------------------|
| Titre         | `# Titre`            | Titre de la pièce   |
| Acte          | `## Acte I`          | Saut de page + titre centré |
| Scène         | `### Scène 1`        | Titre de scène      |
| Réplique      | `**NOM :** texte`    | Nom coloré + texte  |
| Didascalie    | `*indication*`       | Italique grisé      |

---

## Fonctionnalités

### ✏️ Saisie rapide

| Raccourci | Action |
|-----------|--------|
| `Ctrl+Shift+R` | Palette de personnages → insérer une réplique |
| `Ctrl+Shift+D` | Insérer / encadrer une didascalie |
| `Entrée` (fin de réplique) | Nouvelle ligne avec autocomplétion personnage |
| `**` en début de ligne | Autocomplétion des noms de personnages |

> Sur macOS, `Ctrl` est remplacé par `⌘`.

La commande **« Afficher les raccourcis »** (palette `Ctrl+P`) ouvre un récapitulatif de tous ces raccourcis directement dans Obsidian.

### 📊 Statistiques

- Panneau latéral avec le nombre de répliques par personnage
- Icône 🎭 dans la barre ruban pour l'ouvrir
- Actualisation automatique au changement de fichier
- Sur `index.md` : statistiques de la **pièce entière** ; sur une scène : statistiques de cette scène uniquement

### 📁 Découpage (facultatif)

Commande **« Découper en actes/scènes »** dans la palette (`Ctrl+P`) :

```
Roméo et Juliette/
  index.md
  Acte I — La rencontre/
    index.md
    Scène 1 — La place publique.md
    Scène 2 — Le bal.md
  Acte II — La nuit/
    Scène 1 — Le balcon.md
```

> Le fichier original n'est pas supprimé.

### 📄 Export ODT

Commande **« Exporter en ODT… »** : génère `NomDeLaPiece.odt` ouvrable avec **LibreOffice Writer**.

**Styles inclus :**
- Titre de la pièce (centré, majuscules)
- Actes (saut de page, centré)
- Scènes (centré, italique)
- Personnages (5 cm d'indentation, gras)
- Répliques (indentées)
- Didascalies (centrées, italique gris)

**Options d'export :**
- ☑ Inclure la liste des personnages après le titre (triée par ordre d'apparition ou par nombre de répliques)
- ☑ Personnages présents au début de chaque scène

---

## Commandes (palette `Ctrl+P`)

| Commande | Description |
|----------|-------------|
| Nouvelle pièce… | Initialiser une nouvelle pièce (titre, auteur, personnages, actes) |
| Nouvelle scène… | Ajouter une scène dans le dossier courant |
| Insérer une réplique | Ouvrir la palette de personnages (`Ctrl+Shift+R`) |
| Insérer une didascalie | Encadrer le texte sélectionné en didascalie (`Ctrl+Shift+D`) |
| Afficher les statistiques | Ouvrir le panneau latéral des répliques |
| Découper en actes/scènes | Éclater la pièce en dossiers et fichiers |
| Exporter en ODT… | Générer un fichier `.odt` |
| **Afficher les raccourcis** | Récapitulatif de tous les raccourcis du plugin |

---

## Installation

Pré-requis : Obsidian ≥ 1.4.0, **version desktop** (le plugin ne fonctionne pas sur mobile).

### Avec BRAT (recommandé, mises à jour automatiques)

[BRAT](https://github.com/TfTHacker/obsidian42-brat) installe les plugins directement depuis GitHub et les tient à jour.

1. **Paramètres** → **Plugins tiers** → **Parcourir** → installer et activer **BRAT**
2. Palette de commandes (`Ctrl+P`) → **BRAT: Add a beta plugin for testing**
3. Saisir `adrian3d/obsidian-theatre-plugin` → **Add Plugin**
4. **Paramètres** → **Plugins tiers** → activer **Théâtre Writer**

### Manuellement, depuis une release

1. Ouvrir la [dernière release](https://github.com/adrian3d/obsidian-theatre-plugin/releases/latest)
2. Télécharger les trois fichiers `main.js`, `manifest.json` et `styles.css`
3. Les placer dans `<votre vault>/.obsidian/plugins/theatre-writer/` (créer le dossier ; `.obsidian` est un dossier caché)
4. Redémarrer Obsidian, puis **Paramètres** → **Plugins tiers** → activer **Théâtre Writer**

Pour mettre à jour, remplacer les trois fichiers par ceux de la nouvelle release.

> Si les plugins tiers sont désactivés, il faut d'abord désactiver le **mode restreint** dans **Paramètres** → **Plugins tiers**.

---

## Développement

### Pré-requis
- [Docker](https://docs.docker.com/get-docker/) avec Compose, et `make` : Node et npm tournent dans un conteneur (`compose.yaml`), rien à installer sur la machine.
- Un **vault de test** dédié : le découpage et la création de scènes écrivent dans le vault, mieux vaut ne pas développer sur ses vraies pièces.

### Mise en place

```bash
git clone git@github.com:adrian3d/obsidian-theatre-plugin.git
cd obsidian-theatre-plugin
make install
```

Relier le dépôt au vault de test par un lien symbolique (le nom du dossier doit être l'`id` du manifest, `theatre-writer`) :

```bash
ln -s "$PWD" /chemin/vers/vault-de-test/.obsidian/plugins/theatre-writer
```

Sous Windows (invite de commandes en administrateur) :

```bat
mklink /D "C:\chemin\vers\vault-de-test\.obsidian\plugins\theatre-writer" "C:\chemin\vers\obsidian-theatre-plugin"
```

### Boucle de développement

```bash
make dev
```

`make dev` (`npm run dev` dans le conteneur) recompile `main.js` à chaque modification ; `Ctrl+C` pour l'arrêter. Pour qu'Obsidian recharge le plugin sans redémarrer, installer dans le vault de test le plugin [Hot-Reload](https://github.com/pjeby/hot-reload) : il recharge automatiquement tout plugin dont le dossier contient un `.git`, ce qui est le cas du dépôt relié par le lien symbolique.

Sans Hot-Reload : désactiver puis réactiver le plugin dans les paramètres, ou `Ctrl+R` pour recharger Obsidian.

### Vérifications

```bash
make typecheck
make build
```

`make build` produit le `main.js` de production. Ce fichier n'est pas versionné : il est publié dans les releases.

Toute autre commande npm passe par `make npm c="…"`, par exemple :

```bash
make npm c="install -D vue-tsc"
```

Le conteneur tourne avec l'UID/GID de l'utilisateur courant : `node_modules` et `main.js` lui appartiennent, pas à root.

---

## Publier une release

Les releases sont produites par GitHub Actions (`.github/workflows/release.yml`) à chaque tag poussé : la CI vérifie que le tag correspond à la version de `manifest.json`, compile, puis crée une **release brouillon** contenant `main.js`, `manifest.json` et `styles.css`.

1. Partir d'une branche `main` propre et à jour.
2. Monter la version (`V=patch` par défaut, ou `V=minor`, `V=major`) :

   ```bash
   make release V=patch
   ```

   `npm version` met à jour, dans le conteneur, `package.json`, `package-lock.json`, `manifest.json` et `versions.json` ; le commit et le tag (sans préfixe `v`, comme l'exige Obsidian) sont ensuite créés par le git de la machine, avec votre identité et vos clés.
3. Pousser le commit et le tag :

   ```bash
   git push --follow-tags
   ```

4. Sur GitHub → **Releases**, relire le brouillon créé par la CI, compléter les notes si besoin, puis **Publish release**. Tant que la release est en brouillon, BRAT et l'installation manuelle ne la voient pas.

> Si une nouvelle version exige une version plus récente d'Obsidian, modifier et commiter `minAppVersion` dans `manifest.json` **avant** `make release` : `versions.json` enregistre la correspondance version du plugin → version minimale d'Obsidian.

---

## Paramètres

`Paramètres → Plugins tiers → Théâtre Writer`

| Paramètre | Description |
|-----------|-------------|
| Auteur | Nom inséré dans les métadonnées ODT |
| Détection auto | Détecter les personnages dans le fichier actif |
| Personnages fixes | Liste statique toujours disponible en autocomplétion |
