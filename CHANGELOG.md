# Changelog

Historique des versions, affiché dans l'application (menu du compte → Version). Chaque version correspond à un tag git `vX.Y.Z`. L'ancien journal détaillé et technique est conservé dans `docs/changelog-detaille.md`.

## [Non publié]

### Ajouté

- **Fusion de doublons** : depuis la fiche d'une personne, le bouton « Fusionner » (fiche personne et panneau latéral de l'arbre) permet de rechercher la fiche en double, de choisir la valeur à conserver quand les informations diffèrent (nom, genre, naissance, décès, photo), puis de réunir automatiquement faits, parents, conjoints, enfants, médias et sources. Les unions et familles devenues identiques sont regroupées ; réservé aux administrateurs de l'arbre.

## [0.0.17] — 2026-09-25

### Ajouté

- **Page Version** : le menu du compte donne accès à l'historique des versions de l'application.
- **Mon compte** repensé : navigation par sections, photo de profil cliquable, mots de passe affichables ou masquables avec leurs critères visibles, et zone de suppression du compte clairement isolée. Vous pouvez désormais changer votre adresse e-mail en confirmant votre mot de passe actuel.
- **Lieux** : localisation automatique, drapeau du pays sur la fiche, carte des lieux et suggestion de noms normalisés.
- **Fusion d'un fichier GEDCOM** dans un arbre existant, avec validation avant fusion.
- **Relations à confirmer** : une page dédiée pour valider les liens de parenté proposés, et le lien de parenté entre deux personnes.
- **Arbre** : nouvelle barre d'outils, panneau latéral de la personne et sous-menu de navigation.
- **Titre « Racines »** : nouveau lettrage élégant, repris dans le bandeau et le pied de page, dont les feuilles restent visibles en bas de l'écran.
- **Lancement en local avec Docker** (voir le README).

### Modifié

- Refonte visuelle de l'ensemble de l'application ; la page des membres rejoint l'administration de l'arbre.
- Recherche améliorée et liste des personnes plus fluide.
- La page d'activité et l'icône de notification en haut de page disparaissent.
- En thème sombre, le bandeau du haut n'est plus teinté de marron.

## [0.0.16] — 2026-09-14

### Ajouté

- **Numéro Sosa** sur la fiche des ascendants directs de la personne centrale.
- **Minimap** et barre de progression lors des imports GEDCOM.

### Corrigé

- Arbre généalogique : chevauchements de cartes, affichage de la fratrie complète, recentrage, et bouton masquer/afficher les parents qui restait sans effet.

## [0.0.15] — 2026-09-12

### Ajouté

- **Arbre généalogique complet** : affichage progressif par générations autour d'une personne centrale (repérée par une étoile, modifiable depuis la fiche ou l'arbre), avec bascules parents, enfants et fratrie.
- **Assistant « Nouvel arbre »** : création d'un arbre à partir d'une personne, de son père et de sa mère.
- **Fenêtre de détail d'une personne** dans l'arbre : ajout et modification rapides, liens de parenté, portrait.
- **Faits de vie et chronologie** modifiables depuis la fiche.
- **Import GEDCOM** avec les fichiers d'exemple (`npm run sample`).
- Changement de mot de passe dans le compte.

### Modifié

- Adresses de l'application en anglais (`/trees`, `/people`, `/search`, `/account`…).
- Les dates approximatives disparaissent : une date est partielle, complète ou un intervalle.

## [0.0.14] — 2026-09-01

### Ajouté

- Critères d'acceptation et revue finale : la première version complète (V1) est livrée.

## [0.0.13] — 2026-09-01

### Ajouté

- **Vie privée (RGPD)** : export de ses données, suppression de son compte, page Paramètres.

## [0.0.12] — 2026-09-01

### Ajouté

- **Grands arbres** : listes paginées avec chargement progressif.

## [0.0.11] — 2026-09-01

### Ajouté

- **Collaboration** : commentaires sur les fiches, notifications et flux d'activité.

## [0.0.10] — 2026-09-01

### Ajouté

- **Import et export** : GEDCOM, JSON et CSV, avec aperçu, détection des doublons et annulation d'un import.

## [0.0.9] — 2026-09-01

### Ajouté

- **Recherche** de personnes, sources et événements, insensible aux accents et à la casse.

## [0.0.8] — 2026-09-01

### Ajouté

- **Médias** : photos, documents, scans, audio et vidéo rattachés aux personnes, avec gestion de la visibilité.

## [0.0.7] — 2026-09-01

### Ajouté

- **Comptes et permissions** : inscription, connexion, rôles (propriétaire, administrateur, contributeur, lecteur), invitation de membres, protection des personnes vivantes.

## [0.0.6] — 2026-09-01

### Ajouté

- **Historique et corbeille** : chaque modification est conservée et restaurable ; les arbres supprimés vont à la corbeille.

## [0.0.5] — 2026-09-01

### Ajouté

- **Sources et affirmations** : registres, documents, livres… avec niveau de confiance ; les contradictions entre sources sont conservées et signalées.

## [0.0.4] — 2026-09-01

### Ajouté

- **Événements, dates et lieux** : naissance, décès, mariage, résidence…, dates partielles ou approximatives, lieux hiérarchiques, chronologie de la personne.

## [0.0.3] — 2026-08-31

### Ajouté

- **Relations et familles** : unions, filiations, vue familiale avec conjoints, enfants et demi-fratries.

## [0.0.2] — 2026-08-31

### Ajouté

- **Personnes et arbres** : création d'arbres et de personnes, noms multiples, fiche personne.
- Adresses lisibles (`/trees/famille-martin`) au lieu d'identifiants.

## [0.0.1] — 2026-08-31

### Ajouté

- Première version : socle de l'application, création d'un arbre, interface en français et thème « Papier & encre » (clair/sombre).
