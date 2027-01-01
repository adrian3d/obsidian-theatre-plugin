# 🎭 Théâtre Writer — Plugin Obsidian

Plugin pour faciliter l'écriture de pièces de théâtre dans Obsidian.

---

## Format d'écriture

Le plugin utilise du **Markdown étendu** :

```markdown
---
personnages:
  - ROMÉO, fils de Montaigu
  - JULIETTE, fille de Capulet
  - FRÈRE LAURENT
---
# Roméo et Juliette

## Acte I - La rencontre

### Scène 1 - La place publique

*La place principale de Vérone. Des citoyens se promènent.*

**ROMÉO :** Je n'ai jamais vu beauté pareille à cette nuit.

**JULIETTE :** *(à part)* Roméo, Roméo, pourquoi es-tu Roméo ?

**ROMÉO :**
Par quel autre nom appelle-t-on une rose,
Qui sentirait toujours aussi bon ?
```

| Élément             | Syntaxe                                         | Résultat                                      |
|---------------------|-------------------------------------------------|-----------------------------------------------|
| Auteur              | `auteur:` dans les propriétés                   | Sous le titre à l'export, métadonnées ODT et EPUB |
| Distribution        | `personnages:` dans les propriétés              | Autocomplétion, liste des personnages à l'export |
| Titre               | `# Titre`                                       | Titre de la pièce                             |
| Acte                | `## Acte I`                                     | Saut de page + titre centré                   |
| Scène               | `### Scène 1`                                   | Titre de scène                                |
| Réplique            | `**NOM :** texte`                               | Nom en couleur + texte                        |
| Suite, vers         | ligne juste sous la réplique, sans ligne vide   | Même réplique, retour à la ligne conservé     |
| Didascalie          | `*indication*` seule sur sa ligne               | Italique grisé                                |
| Didascalie en ligne | `*(à part)*` dans une réplique                  | Italique dans la réplique                     |

La distribution accepte une liste (`- NOM, description`) ou une table (`NOM: description`). Elle se place dans `index.md` pour une pièce découpée, dans le fichier de la pièce sinon.

C'est la liste des rôles de la pièce : un petit rôle (un garde qui annonce le roi) y figure sans avoir de fiche. Un nom qui parle dans une scène sans y être fait apparaître une notification **« Ajouter à la distribution »** (une fois par nom, jamais pour une faute de frappe d'un nom connu) ; créer une fiche personnage y ajoute aussi le personnage.

---

## Fonctionnalités

Dans les listes et tableaux, **Tab** atteint les boutons d’action ; **Entrée** ou **Espace** les active.

Dans les fenêtres, le focus va au champ prévu, sinon au premier champ ; une confirmation sans champ focus **Annuler**. **Entrée** valide depuis les champs de saisie, **Échap** ferme et rend le focus à l’élément actif auparavant. Les boutons, listes et zones multilignes gardent leurs touches natives.

### ✏️ Écriture

Pendant la frappe (Aperçu en direct comme mode Source), les noms des personnages sont mis en forme, chacun avec sa couleur (voisine de celles de son groupe, s'il en a un), les vers sont en retrait et les didascalies grisées.

| Raccourci | Action |
|-----------|--------|
| `**` en début de ligne | Personnages de **toute la pièce** (toutes ses scènes et sa distribution), le prochain interlocuteur probable en tête ; la recherche porte sur chaque mot, sans tenir compte des accents ; « Nouveau personnage » pour un nom inconnu |
| `Entrée` en fin de réplique ou de didascalie | Ligne vide puis réplique suivante (autocomplétion ouverte) |
| `Entrée` sur un `**` laissé vide | Sortir des répliques, comme pour une liste |
| `Shift+Entrée` en fin de réplique | Vers suivant, dans la même réplique |
| `*` en début de ligne | Didascalies déjà employées dans la pièce (les plus fréquentes d'abord), puis les courantes (« Un temps. », « Il sort. »…) |
| `*(` dans une réplique | Didascalies en ligne : « (à part) », « (bas) »… |
| `>` en début de ligne vide | Encadrés de notes et repère de rapport, dans un document de théâtre |
| `Ctrl+clic` sur un nom | Fiche du personnage (éditeur et mode lecture) |
| `"` | « Guillemets français » avec espaces insécables (réglage) |
| `Ctrl+Shift+R` | Palette de personnages → insérer une réplique |
| `Ctrl+Shift+D` | Encadrer la sélection en didascalie, ou en créer une sous la ligne |
| `Ctrl+Alt+N` | Insérer une note non exportée, ou encadrer la sélection en commentaire |

> Sur macOS, `Ctrl` est remplacé par `⌘`. Ces comportements ne s'appliquent qu'aux documents de théâtre (au moins deux répliques, une distribution, ou une scène d'une pièce découpée) : une note ordinaire contenant un `**Note :**` n'est pas affectée.

La commande **« Raccourcis »** (palette `Ctrl+P`) ouvre un récapitulatif de ces aides à la saisie et de toutes les commandes du plugin, avec leurs raccourcis, ceux que vous avez choisis compris.

### 🔍 Vérifications

L'éditeur souligne (infobulle au survol) :
- un nom très proche d'un autre plus fréquent ou déclaré (`HAMLLET` → `HAMLET`), ou qui n'en diffère que par la casse ou les accents ;
- un nom absent de la distribution, quand la pièce en déclare une ;
- une réplique mal formée, donc ignorée des statistiques et de l'export : `**NOM** :`, `**NOM : **`, `NOM :` sans gras.

### 🗂️ Fiches personnages

**Ctrl+clic** (⌘+clic) sur le nom d'un personnage, clic droit sur une réplique ou commande **« Fiche du personnage… »** : ouvre sa fiche, une note rangée avec la pièce et créée au premier accès (portrait, parcours dans la pièce, relations ; la description de la distribution y est reprise). Pour un personnage qui ne parle pas encore : commande **« Nouvelle fiche : personnage, lieu, accessoire… »**, genre « Personnage ». Créer une fiche fait entrer le personnage dans la distribution ; la fiche reste facultative.

- **Propriétés** : `personnage`, `âge`, `emploi`, `groupe`, `relations` (des liens vers d'autres fiches), exploitables avec Bases ou Dataview. Le `groupe` (une famille, un camp) range les personnages par blocs dans le tableau de présence, la matrice des relations et le tableau des fiches.
- **Dans la pièce** : le bloc ` ```theatre-personnage``` ` de la fiche affiche, à jour, ses répliques, ses mots et sa durée, les scènes où il parle (un clic ou **Entrée** sur le bouton ouvre la scène), sa première et sa dernière apparition, et les personnages avec qui il partage la scène (un clic ouvre leur fiche). Rien n'est écrit dans la fiche : le bloc se recalcule à l'affichage et quand une scène change.
- Commande **« Créer et compléter les fiches personnages… »** : la liste des personnages de la distribution ou des répliques qui n'ont pas de fiche, tous cochés ; décochez les petits rôles qui s'en passent. Les fiches écrites avant le bloc « Dans la pièce » le reçoivent.
- Commande **« Panneau du personnage »** : un panneau latéral qui suit le curseur et montre le personnage de la réplique en cours (description, âge, emploi, groupe, liens), ses rapports en vigueur dans la scène, dans les deux sens, et ses trois répliques précédentes ; chaque élément est un bouton accessible au clavier.

```
Roméo et Juliette/Personnages/ROMÉO.md      ← pièce découpée
Roméo et Juliette - Personnages/ROMÉO.md    ← pièce en un seul fichier
```

### 📝 Notes de l'auteur (jamais exportées)

Les notes restent dans le texte, à leur place, mais ne sortent jamais dans l'export ODT, PDF ou EPUB, et ne comptent ni dans les statistiques, ni dans la durée, ni dans le tableau de présence :

```markdown
**ALICE :** Je t'attendais. %% trop direct ? %%

%%
Idée : couper la scène ici,
et reprendre au matin.
%%

> [!todo] Écrire la réponse de Bob
```

- **Commentaires Obsidian** `%% … %%` : sur une ligne, dans une réplique ou sur plusieurs lignes. Une note glissée entre deux vers ne coupe pas la réplique.
- **Notes de ligne en relecture** : le **+** au survol d’une ligne ouvre un encadré `> [!note] …` juste après la ligne source, avec un choix de type, sans modifier le texte de la réplique ni l’exporter.
- **Encadrés** `> [!note]`, `> [!todo]`, `> [!question]`… : visibles en lecture, repliables.
- Commande **« Insérer une note (non exportée) »** (`Ctrl+Alt+N`, `⌘+⌥+N` sur macOS) : met la sélection en commentaire, ou ouvre un commentaire au curseur. Dans un document de théâtre, `>` sur une ligne vide propose aussi les encadrés de notes (`note`, `todo`, `question`…), au même titre que `[!rapport]` ; `> [` permet de filtrer le type.
- Commande **« Notes de la pièce »** : un onglet rassemble les notes de toutes les scènes, rangées par acte et scène, avec leur genre (note, à faire, question) ; un clic ou **Entrée** sur le bouton amène à la note.
- **Fichier hors pièce** : `export: false` dans les propriétés d'un fichier rangé parmi les scènes (scène coupée, notes d'acte) le sort de la pièce : ni export, ni statistiques, ni relecture. L'index garde son lien.

### 📓 Carnet de la pièce (world building)

Un dossier de fiches de travail rangé avec la pièce, jamais exporté :

```
Roméo et Juliette/Carnet/Carnet.md            ← page d'accueil, listes de fiches à jour
Roméo et Juliette/Carnet/Lieux/Vérone.md
Roméo et Juliette - Carnet/…                  ← pièce en un seul fichier
```

- Commande **« Nouvelle fiche : personnage, lieu, accessoire… »** : choisir le genre (Personnage, Lieu, Accessoire, Thème, Contexte, Documentation, Mise en scène) et le nom ; la fiche est créée dans son dossier (Personnages, ou celui de son genre dans le carnet), avec ses rubriques et, pour le carnet, la propriété `carnet:` (pour Bases ou Dataview). Elle marche aussi depuis une fiche ou la page du carnet.
- Commande **« Carnet de la pièce »** : la page d'accueil liste les fiches par genre, fiches personnages comprises. Le texte que vous y ajoutez est conservé, comme les liens vers des fiches encore à écrire.
- Les liens `[[Vérone]]` du texte, les rétroliens et la vue graphe d'Obsidian relient les fiches aux scènes.

### 🔗 Relations entre personnages

Deux sortes de relations, à deux endroits :

- **Les liens**, qui ne changent pas (parenté, mariage, fratrie), sont des propriétés de la fiche : `parents`, `enfants`, `conjoint`, `fratrie`, `relations`. Commande **« Ajouter un lien entre personnages… »** : « HAMLET enfant de GERTRUDE » écrit `parents` dans la fiche d'HAMLET et `enfants` dans celle de GERTRUDE, fiches créées s'il le faut.
- **Les rapports**, qui évoluent (amour, méfiance, trahison…), sont notés dans la scène où ils changent, par un encadré jamais exporté :

  ```markdown
  > [!rapport] HAMLET → OPHÉLIE : rejet
  > Il la repousse pour la protéger.
  ```

  `→` pour un sens, `↔` pour un rapport mutuel. Commande **« Noter un rapport… »** : les personnages de la scène d'abord, les rapports déjà employés proposés. Au clavier, `>` sur une ligne vide ouvre les encadrés et `> [` permet de filtrer le type : `[!rapport]`, les personnages (ceux de la scène d'abord), la flèche, puis les rapports de la pièce par fréquence et des rapports courants. Le repère est daté par sa place : il reste juste si l'on déplace ou renumérote les scènes. L'état au lever du rideau s'écrit dans la rubrique « Rapports » de la fiche : `- [[OPHÉLIE]] (amour) : il l'aime.` Les versions précédentes écrivaient `[!relation]` et `## Relations` : ces anciens noms ne sont plus lus, remplacez-les par `[!rapport]` et `## Rapports`.

Ce que le plugin en tire :

- **Dans la fiche**, le bloc « Dans la pièce » montre les liens et la frise des rapports partenaire par partenaire (→ le sien, ← celui de l'autre, ↔ mutuel) ; ce qui est à vérifier pour ce personnage y est listé.
- **« Relations de la pièce »** : une page du carnet avec les liens et la chronologie de chaque paire. Une fois créée, elle se met à jour toute seule quand une fiche ou une scène change ; la carte Canvas et la page d'accueil du carnet aussi.
- **« Matrice des relations »** : les personnages en lignes et en colonnes ; un curseur choisit le moment (du lever du rideau à la dernière scène) et chaque case donne le rapport en vigueur, les scènes partagées et les répliques échangées jusque-là. Les noms de personnages sont des boutons pilotables au clavier. Les personnages d'un même groupe sont côte à côte ; « De » et « vers » n'affichent qu'un camp face à un autre, et « Par groupe » résume la matrice camp par camp (natures de rapport les plus fréquentes, scènes et répliques entre eux).
- **« Carte des relations (Canvas) »** : `Carnet/Relations.canvas`, fiches en cartes, rapports en flèches étiquetées de leur évolution (« amour → rejet »), liens par le bas des cartes, chaque carte à la couleur de son groupe. Les cartes déplacées à la main gardent leur place. Depuis la matrice, « Carte à ce moment » dessine la carte du moment choisi.
- **« Tableau des fiches (Bases) »** : `Carnet/Fiches personnages.base`, toutes les fiches en tableau groupé par `groupe`, modifiable sur place (âge, emploi, groupe, liens), et en cartes. Créé une fois, puis à vous de l'adapter ; une base déjà créée sous son ancien nom, `Distribution.base`, reste celle qu'on ouvre.

- **« Cohérence de la pièce »** : un onglet qui rassemble, sans rien imposer, ce qui cloche. *Parenté* : son propre parent ou ancêtre, enfant et frère ou sœur de son parent, parent plus jeune que son enfant (propriété `âge`) sont incohérents ; parent à peine plus âgé, conjoints de la même famille, plus de deux parents sont à vérifier. *Liens et rapports* : lien écrit dans une seule fiche (bouton pour compléter l'autre), rapport entre personnages qui ne se croisent jamais, repère qui cite un muet de la scène, bascule sans rencontre, deux rapports dans la même scène. *Présence* : partenaires fréquents sans lien noté, personnage qui disparaît dans le dernier tiers, rôle muet jamais nommé. « Ajouter un lien… » vérifie la parenté avant d'écrire et demande confirmation.
- **« Arbre généalogique (Breadcrumbs) »** : avec le plugin communautaire [Breadcrumbs](https://github.com/SkepticMystic/breadcrumbs), `Carnet/Arbre généalogique.md` montre chaque famille en arbre, tenu à jour. La première fois, Théâtre Writer propose d'apprendre à Breadcrumbs les champs de parenté des fiches (`parents`, `enfants`, `conjoint`, `fratrie`) et leurs réciproques ; rien n'est retiré de ses réglages.

Canvas et Bases sont des plugins du cœur d'Obsidian, Breadcrumbs un plugin communautaire : leurs commandes ne paraissent que s'ils sont activés.

### 🪪 Renommer un personnage

Commande **« Renommer un personnage… »**, ou clic droit sur une réplique (le nom suggéré par la vérification est prérempli). Le renommage porte sur toutes les scènes de la pièce, sur sa distribution et, en option, sur le nom cité dans le texte (mot entier, même casse). Renommer vers un nom existant fusionne les deux personnages. La fiche suit : elle est renommée (fichier, titre, propriété `personnage`, liens des autres fiches et du carnet), ou versée dans la fiche du nom existant en cas de fusion. Les repères `[!rapport]` sont toujours renommés.

### 🔢 Numérotation

- **« Insérer une scène numérotée »** : insère `### Scène N` au curseur et renumérote les scènes suivantes.
- **« Renuméroter les actes et scènes »** : dans une pièce en un seul fichier, renumérote les titres (chiffres ou romains, suffixes `2b`/`bis` retirés) ; dans une pièce découpée, renomme aussi les fichiers des scènes. La numérotation continue d'un acte à l'autre est conservée.
- **« Nouvelle scène… »** propose d'insérer la scène juste après la scène ouverte : les suivantes sont renumérotées.

### 🧭 Navigation

- **« Scène suivante »** / **« Scène précédente »**, en édition comme en lecture (raccourcis à choisir dans *Paramètres → Raccourcis*).
- **« Aller à la scène… »** : liste des actes et scènes de la pièce.
- **« Structure de la pièce »** : panneau latéral avec l'arborescence des actes et scènes. La scène active est surlignée ; un clic ou **Entrée** ouvre la scène. Au clavier dans le panneau : **↑ / ↓** pour naviguer, **→ / ←** pour déplier/replier un acte, **Entrée** pour ouvrir la scène, **Échap** pour fermer. La commande bascule l'affichage du panneau.
- **« Relecture de la pièce »** : toutes les scènes d'une pièce découpée dans une seule vue, mise à jour à chaque modification, avec un bouton *Modifier* par scène. Survolez une ligne de texte pour afficher son **+**, ou atteignez-le avec **Tab**. Quand le **+** a le focus, **↑ / ↓** change de ligne et surligne la ligne active. Un clic ou **Entrée** ouvre un champ avec un sélecteur de type lisible et coloré (**Note** par défaut, **À faire**, **Question**, **Attention**, **Idée**, et le type personnalisé d’une note existante). Chaque type a sa couleur. **Tab** parcourt le type, la note et les boutons ; **Entrée** enregistre depuis le champ de note, **Échap** quitte le focus de la ligne sans quitter la relecture ; dans le champ de note, il annule l’édition et rend le focus au **+**. La note est écrite dans un encadré `> [!type] …` juste après la ligne source, jamais exportée et rassemblée dans **Notes de la pièce**. Elle apparaît sous la ligne en rendu normal ; **« Aperçu sans notes »** la masque tout en permettant de la modifier, et **« Afficher les notes »** la réaffiche. Les anciennes notes `%% … %%` sont converties en encadré lorsque leur édition est validée.

### 📊 Statistiques

- Panneau latéral : répliques par personnage (mots et durée au survol), total de mots et durée estimée ; mis à jour pendant la frappe
- Temps de parole par groupe : la part des mots de chaque camp, dès qu'une fiche a un `groupe`
- Temps de parole par comédien, selon la répartition des rôles choisie dans un menu (ou la page de répartition ouverte)
- Icône « Statistiques » dans la barre ruban pour l'ouvrir
- Statistiques de la **pièce entière**, comme les autres vues, depuis n'importe lequel de ses fichiers
- Barre d'état : scène en cours, nombre de répliques, durée estimée ; la pièce entière au survol, ou hors d'une scène (débit réglable)
- **Tableau de présence** : grille scènes × personnages, avec le nombre de répliques par case (mots au survol, case d'autant plus teintée que le personnage parle) ; un clic ou **Entrée** sur le bouton ouvre la scène. Les personnages de la distribution viennent en tête, rôles muets compris, rangés par groupe s'ils en ont un ; la ligne de chaque groupe donne sa part des mots, scène par scène ; un menu n'affiche qu'un groupe.
- **Répartition des rôles** : un comédien par rôle, enregistré dans `Carnet/Répartition des rôles.md` (une propriété `PERSONNAGE: Comédien` par rôle de la distribution ; un rôle ajouté à la distribution y reçoit sa ligne vide). L'onglet signale, scène par scène, le comédien attendu deux fois : deux de ses rôles qui se donnent la réplique (incohérent), qui se succèdent dans la scène (changement rapide), ou dont l'un n'est nommé que dans une didascalie (à vérifier). Puis les chiffres de chaque comédien (rôles, répliques, scènes, part des mots, durée) et une grille comédien × scène. « Nouvelle hypothèse » copie la page pour comparer plusieurs répartitions.

### ✍️ Objectif d'écriture

Les mots écrits dans vos pièces sont comptés jour par jour, en net (une suppression se décompte). Avec un **objectif quotidien** (réglage), la barre d'état affiche la progression (`320/500 mots`, ✓ une fois atteint) ; le panneau des statistiques montre la journée et les sept derniers jours.

### 🕰️ Versions de la pièce

- **« Enregistrer une version de la pièce… »** : fige la pièce entière (assemblée si elle est découpée) sous un nom, dans `Versions/` à côté de la pièce.
- **« Comparer avec une version… »** : lignes ajoutées et supprimées depuis cette version, avec leur contexte.

### 📁 Découpage (facultatif)

Commande **« Découper en actes et scènes »** dans la palette (`Ctrl+P`) :

```
Roméo et Juliette/
  index.md                         ← titre, distribution, liens vers les scènes
  Acte I - La rencontre/
    Scène 1 - La place publique.md
    Scène 2 - Le bal.md
  Acte II - La nuit/
    Scène 1 - Le balcon.md
  Personnages/                     ← fiches des personnages
  Versions/                        ← versions enregistrées
```

Pour les scènes créées ou redécoupées avec cette version, le nom du fichier de scène porte son titre : aucune ligne `###` redondante n’est écrite. La relecture et les exports recréent ce titre à partir du nom du fichier. Les anciennes scènes qui contiennent encore leur titre restent lisibles.

> Le fichier original n'est pas supprimé ; l'index de la pièce découpée s'ouvre aussitôt. Les fiches, versions et carnet déjà créés à côté du fichier (`Roméo et Juliette - Personnages/`…) sont rangés dans le dossier de la pièce, et le tableau des fiches (Bases) suit. Si la pièce a déjà été découpée, la commande liste les fichiers qu'elle remplacerait et demande confirmation. Les dossiers `Personnages` et `Versions` ne sont jamais lus comme des actes. Une pièce sans actes donne des scènes à la racine du dossier. Les liens de `index.md` sont tenus à jour à chaque nouvelle scène et à chaque renumérotation.

### 📄 Export ODT, PDF et EPUB

Commandes **« Exporter en ODT… »**, pour **LibreOffice Writer**, **« Exporter en PDF… »**, prêt à imprimer ou à envoyer, et **« Exporter en EPUB… »**, pour une liseuse, une tablette ou un téléphone. Les trois formats partagent la même mise en page, et la fenêtre laisse passer de l'un à l'autre. Elle reprend les choix du dernier export (mise en page, liste des personnages et son ordre, personnages présents, typographie) et le dossier où la même pièce a été exportée.

**Mises en page :** la fenêtre d'export présente cinq modèles, chacun avec un aperçu.

| Modèle | Format | Usage |
|---|---|---|
| Manuscrit de travail | A4 | Répliques en retrait sous le nom, didascalies centrées |
| Édition | A5 | Livre : noms centrés en petites capitales, texte justifié, vers numérotés, personnages présents sous chaque scène |
| Tapuscrit de soumission | A4 | Comités de lecture : Times 12, interligne 1,5, noms en gras à gauche |
| Format anglo-saxon | Lettre US | Courier 12, nom centré, didascalies en fort retrait, page numérotée acte-scène-page |
| Cahier de régie | A4 | Répétitions : colonne de notes à droite, répliques numérotées, une scène par page |

**« Personnaliser la mise en page »** donne accès à chacun des réglages, avec un aperçu en direct : format, marges, police, taille, interligne, justification, alinéa ; titres d'acte et de scène ; place et casse du nom, retrait du texte, didascalie d'ouverture `*(…)*` (dans la réplique, accolée au nom, ou sur sa ligne) ; alignement, retrait et parenthèses des didascalies ; numérotation des vers ou des répliques ; colonne de notes ; acte et scène en cours (en-tête, pied de page, avec ou sans le titre de la pièce) ; place et forme du numéro de page. Dès qu'un réglage s'écarte du modèle, la mise en page devient « personnalisée ». La dernière mise en page utilisée est retenue pour l'export suivant.

Une mise en page personnalisée peut être **enregistrée comme modèle** : donnez-lui un nom sous la description et cliquez sur « Enregistrer comme modèle ». Elle rejoint les cartes, avec la case « Personnages présents au début de chaque scène ». Pour mettre à jour un de vos modèles, choisissez-le, retouchez-le, puis « Remplacer le modèle » ; pour le supprimer, survolez sa carte et cliquez sur la croix. Les noms des modèles fournis sont réservés.

La page de titre porte le titre et, sous lui, l'auteur (propriété `auteur:` de la pièce, à côté de `personnages:`) ; elle n'a ni en-tête ni numéro ; la page qui ouvre un acte n'affiche que son numéro. En ODT, le numéro acte-scène-page devient un numéro de page simple, et la colonne de notes est séparée par un filet, sans lignes.

En EPUB, le texte suit l'écran et la liseuse règle la taille des caractères : format de page, marges, taille, colonne de notes, en-tête, pied et numéro de page n'existent pas (la fenêtre les retire). Le reste de la mise en page s'applique, les retraits dans la même proportion de la largeur. La table des matières range les scènes sous leur acte ; chaque acte commence une page, chaque scène aussi si la mise en page le demande. Un nouvel export de la même pièce (même titre, même auteur) garde le même identifiant, pour que la liseuse remplace l'ancien.

**Contenu :**
- Exporter toute la pièce, ou **le texte d'un rôle** : ses scènes et ses répliques, chacune précédée de sa **réplique d'appel** (le nom de celui qui parle avant lui et ses huit derniers mots, en gris). Commande **« Exporter le texte d'un rôle… »** : la fenêtre s'ouvre en PDF, ODT ou EPUB au choix, avec le personnage de la réplique sous le curseur déjà choisi.
- ☑ Inclure la liste des personnages après le titre (ordre de la distribution avec les descriptions, d'apparition, ou par nombre de répliques)
- ☑ Personnages présents au début de chaque scène
- ☑ Typographie française : « », espaces insécables avant `; : ! ?`, `…`, apostrophes courbes

Une fois l'export terminé, la notification propose un bouton **« Ouvrir »** qui ouvre le fichier dans l'application par défaut du système.

---

## Commandes (palette `Ctrl+P`)

Les commandes de la pièce sont proposées depuis tout ce qui en fait partie : une scène, l'index, une fiche, une page du carnet, le tableau des fiches, la carte des relations, ou l'onglet d'une de ses vues. Seules celles qui écrivent au curseur demandent une scène ouverte dans l'éditeur ; « Nouvelle scène… », hors d'une scène, ajoute la scène à la fin de la pièce.

| Commande | Description |
|----------|-------------|
| Nouvelle pièce… | Initialiser une nouvelle pièce (titre, auteur, distribution, actes) |
| Nouvelle scène… | Ajouter une scène dans le dossier courant, à la fin ou après la scène ouverte |
| Insérer une réplique… | Ouvrir la palette de personnages (`Ctrl+Shift+R`) |
| Insérer une didascalie | Encadrer la sélection ou créer une didascalie (`Ctrl+Shift+D`) |
| Insérer une scène numérotée | Nouvelle scène au curseur, scènes suivantes renumérotées |
| Renuméroter les actes et scènes | Titres (et fichiers d'une pièce découpée) |
| Scène suivante / Scène précédente | Se déplacer de scène en scène |
| Aller à la scène… | Choisir une scène de la pièce |
| Structure de la pièce | Panneau latéral avec l'arborescence des actes et scènes, navigation clavier |
| Relecture de la pièce | Vue continue de toutes les scènes, notes de ligne typées et pilotables au clavier, mode **Aperçu sans notes** |
| Renommer un personnage… | Dans toute la pièce |
| Fiche du personnage… | Celui de la réplique sous le curseur, sinon au choix |
| Créer et compléter les fiches personnages… | Fiches manquantes au choix, bloc « Dans la pièce » ajouté aux anciennes |
| Panneau du personnage | Le personnage qui parle sous le curseur, ses rapports dans la scène, ses dernières répliques |
| Ajouter un lien entre personnages… | Parenté, mariage, fratrie : écrit dans les deux fiches |
| Noter un rapport… | Repère `[!rapport]` au curseur |
| Relations de la pièce | Page des liens et de la chronologie des rapports |
| Matrice des relations | Rapports au moment choisi, scènes partagées, répliques échangées |
| Carte des relations (Canvas) | Carte générée dans le carnet |
| Tableau des fiches (Bases) | Fiches personnages en tableau, modifiable sur place |
| Cohérence de la pièce | Parenté, liens, rapports et présence : ce qui cloche |
| Arbre généalogique (Breadcrumbs) | Familles en arbre, si Breadcrumbs est installé |
| Tableau de présence | Scènes × personnages |
| Répartition des rôles | Un comédien par rôle : conflits de présence, chiffres par comédien |
| Enregistrer une version de la pièce… | Figer la pièce sous un nom |
| Comparer avec une version… | Différences depuis une version |
| Insérer une note (non exportée) | Commentaire `%% … %%` sur la sélection ou au curseur (`Ctrl+Alt+N`) |
| Notes de la pièce | Toutes les notes et choses à faire, par scène |
| Nouvelle fiche : personnage, lieu, accessoire… | Personnage, lieu, accessoire, thème, contexte, documentation, mise en scène |
| Carnet de la pièce | Page d'accueil des fiches de travail |
| Mettre à jour le carnet | Régénérer tout de suite l'accueil du carnet, la page et la carte des relations |
| Statistiques | Panneau latéral des répliques et de l'objectif d'écriture |
| Découper en actes et scènes | Éclater la pièce en dossiers et fichiers |
| Exporter en ODT… / en PDF… / en EPUB… | Générer un fichier `.odt`, `.pdf` ou `.epub` |
| Exporter le texte d'un rôle… | Ses répliques et leurs répliques d'appel, pour le comédien |
| **Raccourcis** | Récapitulatif de tous les raccourcis du plugin |

---

## Installation

Pré-requis : Obsidian ≥ 1.4.4, **version desktop** (le plugin ne fonctionne pas sur mobile).

### Avec BRAT (recommandé, mises à jour automatiques)

[BRAT](https://github.com/TfTHacker/obsidian42-brat) installe les plugins directement depuis GitHub et les tient à jour.

1. **Paramètres** → **Plugins tiers** → **Parcourir** → installer et activer **BRAT**
2. Palette de commandes (`Ctrl+P`) → **BRAT: Add a beta plugin for testing**
3. Saisir `adrian3d/obsidian-theatre-plugin` → **Add Plugin**
4. **Paramètres** → **Plugins tiers** → activer **Théâtre Writer**

### Manuellement, depuis une release

1. Ouvrir la [dernière release](https://github.com/adrian3d/obsidian-theatre-plugin/releases/latest)
2. Télécharger les trois fichiers `main.js`, `manifest.json` et `styles.css`
3. Les placer dans `<votre coffre>/.obsidian/plugins/theatre-writer/` (créer le dossier ; `.obsidian` est un dossier caché)
4. Redémarrer Obsidian, puis **Paramètres** → **Plugins tiers** → activer **Théâtre Writer**

Pour mettre à jour, remplacer les trois fichiers par ceux de la nouvelle release.

> Si les plugins tiers sont désactivés, il faut d'abord désactiver le **mode restreint** dans **Paramètres** → **Plugins tiers**.

---

## Développement

### Pré-requis
- [Docker](https://docs.docker.com/get-docker/) avec Compose, et `make` : Node, npm et la génération du site tournent dans des conteneurs (`compose.yaml`), rien à installer sur la machine.
- Un **coffre de test** dédié : le découpage et la création de scènes écrivent dans le coffre, mieux vaut ne pas développer sur ses vraies pièces.

### Mise en place

```bash
git clone git@github.com:adrian3d/obsidian-theatre-plugin.git
cd obsidian-theatre-plugin
make install
```

Relier le dépôt au coffre de test par un lien symbolique (le nom du dossier doit être l'`id` du manifest, `theatre-writer`) :

```bash
ln -s "$PWD" /chemin/vers/coffre-de-test/.obsidian/plugins/theatre-writer
```

Sous Windows (invite de commandes en administrateur) :

```bat
mklink /D "C:\chemin\vers\coffre-de-test\.obsidian\plugins\theatre-writer" "C:\chemin\vers\obsidian-theatre-plugin"
```

### Boucle de développement

```bash
make dev
```

`make dev` (`npm run dev` dans le conteneur) recompile `main.js` à chaque modification ; `Ctrl+C` pour l'arrêter. Pour qu'Obsidian recharge le plugin sans redémarrer, installer dans le coffre de test le plugin [Hot-Reload](https://github.com/pjeby/hot-reload) : il recharge automatiquement tout plugin dont le dossier contient un `.git`, ce qui est le cas du dépôt relié par le lien symbolique.

Sans Hot-Reload : désactiver puis réactiver le plugin dans les paramètres, ou `Ctrl+R` pour recharger Obsidian.

### Conception SOLID

Les nouveaux modules suivent les principes **SOLID** : une responsabilité par module (SRP), des extensions par composition plutôt que par modification du code existant (OCP), le respect des contrats (LSP), des interfaces minimales (ISP) et des dépendances abstraites (DIP). Les contrats partagés sont explicités dans des types dédiés, et les modules DOM ne contiennent pas la logique de persistance.

### Vérifications

```bash
make typecheck
make test
make build
```

- `make typecheck` vérifie les types de tout le code, composants `.vue` et tests compris (`vue-tsc`).
- `make test` lance les tests (Vitest) ; `make test-watch` les relance à chaque modification, `make coverage` mesure la couverture (rapport HTML dans `coverage/`).
- `make build` produit le `main.js` de production. Ce fichier n'est pas versionné : il est publié dans les releases.

Les tests vivent dans `test/` : `test/unit/` pour les modules, `test/unit/components/` pour les composants Vue (Vue Test Utils, DOM simulé par happy-dom). Le paquet `obsidian` ne contient que des types : les tests le remplacent par un double, `test/obsidian/`, avec un coffre en mémoire (`FakeApp.with({ 'Pièce/index.md': '…' })`) et un éditeur réduit à un texte et un curseur (`FakeEditor.at('ab|c')`).

Toute autre commande npm passe par `make npm c="…"`, par exemple :

```bash
make npm c="install -D un-paquet"
```

Le conteneur tourne avec l'UID/GID de l'utilisateur courant : `node_modules` et `main.js` lui appartiennent, pas à root.

### Guide et captures

`make site` exécute `python3 site/src/build.py` dans le service `site` de Compose et régénère les pages HTML. On peut aussi le lancer directement avec `docker compose run --rm site`.

`make site-shots` et `make site-stop` restent des commandes hôtes, car elles pilotent Obsidian et Flatpak. `make release` conserve également Git sur l'hôte pour préserver ton identité et tes clés.

#### Instance Obsidian de test sous Windows

Pour les essais manuels, le plugin a été compilé avec `docker compose run --rm node npm run build`, puis `main.js`, `manifest.json` et `styles.css` ont été copiés dans `.obsidian/plugins/theatre-writer` d’un coffre isolé. Le coffre de test était `C:\Users\adria\.cache\theatre-writer-test\Théâtre` et son profil Obsidian `C:\Users\adria\.cache\theatre-writer-test\config\obsidian`.

Depuis Git Bash, à la racine du dépôt :

```bash
OBSIDIAN_CMD="/c/Users/adria/AppData/Local/Obsidian/Obsidian.exe"
TEST_WORK="$HOME/.cache/theatre-writer-test"

"$OBSIDIAN_CMD" \
  --user-data-dir="$TEST_WORK/config/obsidian" \
  --remote-debugging-port=9225
```

Le port `9225` expose le protocole de débogage Chrome pour piloter la vue et vérifier le focus (`http://127.0.0.1:9225/json`). Ce profil et ce coffre sont distincts de l’Obsidian personnel ; ne pas utiliser le port de débogage avec le coffre personnel.

#### Captures d’écran

La voie automatisée du dépôt est `make site-shots`, puis les commandes de `site/src/capture/obsidian.sh` : `eval`, `key`, `click`, `shot`, etc. Sous Linux, le script lance Obsidian headless avec Flatpak sur le port `9223`, capture le PNG avec `Page.captureScreenshot` via `cdp.mjs`, puis le convertit en WebP avec `cwebp` dans `site/img/`. `make site-stop` arrête cette instance.

Sous Windows, la capture des notes de ligne a été faite avec un second Obsidian headless, isolé dans un profil distinct :

```bash
CAPTURE_WORK="$HOME/.cache/theatre-line-notes-capture-2"

"$OBSIDIAN_CMD" \
  --user-data-dir="$CAPTURE_WORK/config/obsidian" \
  --ozone-platform=headless \
  --use-angle=swiftshader \
  --enable-unsafe-swiftshader \
  --remote-debugging-port=9224
```

Les interactions et captures ont été pilotées par `site/src/capture/cdp.mjs` avec Node 24 dans Docker, en `--network host`. Pour joindre Obsidian depuis Docker Desktop, une copie temporaire de `cdp.mjs` remplaçait `127.0.0.1` par `192.168.65.254` (l’adresse de cette machine) :

```bash
sed 's/127\.0\.0\.1/192.168.65.254/g' \
  site/src/capture/cdp.mjs > site/src/capture/.cdp-host.mjs
```

Le fichier temporaire a été supprimé après usage. `shot` appelle `Page.captureScreenshot`, puis le PNG est converti en WebP dans `site/img/`. Les captures sur l’instance visible `9225` ont été évités après des blocages : pour une nouvelle capture, utiliser une instance headless séparée.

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
| Mise en forme dans l'éditeur | Noms, vers et didascalies mis en forme pendant la frappe |
| Une couleur par personnage | Même couleur pour un personnage, dans l'éditeur comme en lecture ; couleurs voisines dans un même groupe |
| Vérifications | Noms suspects, absents de la distribution, répliques mal formées |
| Guillemets français à la frappe | `"` devient « ou » dans une pièce |
| Détection automatique des personnages | Propose les personnages de toutes les scènes de la pièce |
| Personnages fixes | Liste proposée dans toutes les pièces (préférer `personnages:` pour une seule pièce) |
| Barre d'état | Scène en cours, répliques, durée estimée |
| Débit de parole | Mots par minute pour estimer les durées |
| Objectif quotidien | Mots à écrire par jour (0 : pas d'objectif) |
| Auteur | Proposé à la création d'une pièce, qui le garde dans sa propriété `auteur:` (page de titre et métadonnées de l'export) |
| Typographie française par défaut | Case de la fenêtre d'export, qui retient le dernier choix |
