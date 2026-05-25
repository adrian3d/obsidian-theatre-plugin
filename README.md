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

### Pré-requis
- [Node.js](https://nodejs.org/) ≥ 18
- Obsidian ≥ 1.4.0 (desktop)

### Étapes

```bash
# 1. Cloner / copier le dossier
cd ~/obsidian-theatre-plugin

# 2. Installer les dépendances
npm install

# 3. Compiler (production)
npm run build

# 4. Copier dans votre vault
cp main.js manifest.json styles.css \
  /chemin/vers/votre-vault/.obsidian/plugins/theatre-writer/
```

> **Astuce** : pendant le développement, `npm run dev` recompile automatiquement à chaque modification.

### Activer le plugin
1. Obsidian → **Paramètres** → **Plugins tiers**
2. Désactiver le mode sans risque si demandé
3. Cliquer **Parcourir** → trouver `Théâtre Writer` → **Activer**

---

## Paramètres

`Paramètres → Plugins tiers → Théâtre Writer`

| Paramètre | Description |
|-----------|-------------|
| Auteur | Nom inséré dans les métadonnées ODT |
| Détection auto | Détecter les personnages dans le fichier actif |
| Personnages fixes | Liste statique toujours disponible en autocomplétion |
