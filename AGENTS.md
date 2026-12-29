# Théâtre Writer — instructions pour les agents

Les consignes de référence de ce dépôt sont dans `CLAUDE.md` ; les lire avant toute modification. Elles s’appliquent aux sessions Mistral Vibe comme aux autres agents. `README.md` et les fragments de `site/src/pages/` documentent le comportement visible de l’interface.

Rappels essentiels :

- TypeScript, Vue 3 et CodeMirror 6 ; npm s’exécute uniquement dans Docker, via `make build`, `make typecheck`, `make test` ou `make npm c="…"`.
- Les modules purs ne dépendent pas d’Obsidian. Les commandes d’éditeur restent dans `src/editor-commands.ts` et les fonctionnalités dans `src/features/`.
- Écrire le code selon **SOLID** : une responsabilité par module (SRP), des extensions par composition plutôt que par modification du code existant (OCP), le respect des contrats (LSP), des interfaces minimales (ISP) et des dépendances abstraites (DIP).
- Les identifiants de commandes sont publics : ne pas les renommer pour ajouter une fonctionnalité.
- Toute modification visible doit être reflétée dans `README.md` et dans les fragments du guide, puis `make site` régénère les pages HTML.
- Les tests Vitest utilisent les doubles d’Obsidian de `test/obsidian/` ; ne pas lancer npm ou npx directement sur l’hôte.
