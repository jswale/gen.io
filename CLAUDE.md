@AGENTS.md

# Page Version et changelog

La page `/version` affiche `CHANGELOG.md` (voir `src/features/version/`). Règles de maintenance :

- **Après chaque commit** : mettre à jour `CHANGELOG.md` pour enrichir ou corriger la section « Non publié », qui couvre le code modifié depuis le dernier tag.
- **Avant chaque montée de version (bump)** : réécrire cette section en une entrée de version **concise et non technique** (ce que voit l'utilisateur, pas les détails d'implémentation), puis **poser le tag git annoté `vX.Y.Z`** de la version (incrément de patch par défaut, série `0.0.x`).
- **À chaque bump** : mettre à jour le numéro de version dans `package.json` (`version`).
