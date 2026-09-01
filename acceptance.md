# Critères d'acceptation — Généalogie V1

Jeu de critères transversaux couvrant le modèle métier, les permissions, le
versionnement, l'import/export, l'UX, la sécurité et la confidentialité.
Chaque critère est vérifiable (manuellement ou par test automatisé).

## Modèle métier

- [ ] Une personne est indépendante d'un compte utilisateur (`Person` ≠ `User`).
- [ ] Une personne est rattachée à un ou plusieurs arbres (`Membership`).
- [ ] Une même personne peut apparaître dans plusieurs arbres.
- [ ] Les noms sont culturellement neutres (prénoms, parties de nom, particule, suffixe).
- [ ] La forme originale d'un nom est toujours conservée (jamais détruite par la normalisation).
- [ ] Les dates partielles, approximatives et les intervalles sont représentés et affichés correctement.
- [ ] Les lieux sont hiérarchiques (pays → région → ville…).
- [ ] Les événements sont typés et peuvent avoir des participants avec rôle.
- [ ] Une source est distincte d'une citation, elle-même distincte d'une assertion.
- [ ] Les contradictions entre sources sont conservées (jamais écrasées).
- [ ] Les unions multiples et les familles recomposées (demi-fratries) sont représentées.
- [ ] Les relations supposées/incertaines portent un niveau de certitude.

## Permissions (côté serveur)

- [ ] Un non-membre d'un arbre n'a accès à aucune donnée de cet arbre, y compris via l'API directe (403).
- [ ] READER voit mais ne crée pas, ne modifie pas, ne supprime pas.
- [ ] CONTRIBUTOR crée, modifie et gère les sources, mais ne supprime pas et ne gère pas les membres.
- [ ] ADMIN supprime, exporte et gère les membres.
- [ ] OWNER possède toutes les permissions et est le créateur par défaut.
- [ ] La gestion des membres (ajout par e-mail, rôle) n'est possible que par OWNER/ADMIN.
- [ ] L'export est filtré par la permission EXPORT (403 sinon).
- [ ] Aucune règle de permission n'est fiable si elle n'est appliquée que côté UI.

## Versionnement & historique

- [ ] Chaque mutation (création, modification, suppression) produit un `Change`.
- [ ] La restauration d'une personne crée une nouvelle version RESTORE, jamais une réécriture.
- [ ] La suppression logique (corbeille) conserve les données et permet la restauration.
- [ ] La purge définitive est distincte de la suppression logique.
- [ ] La corbeille d'arbres est visible et permet la restauration.

## Import / export

- [ ] Un import GEDCOM est prévisualisé avant confirmation.
- [ ] Les doublons sont proposés par nom normalisé, jamais fusionnés automatiquement.
- [ ] Un import peut être annulé (rollback) sans toucher aux données préexistantes.
- [ ] L'export JSON préserve la richesse ; l'export CSV/GEDCOM couvre les personnes.
- [ ] Le rapport de pertes GEDCOM est signalé (noms incomplets).

## UX

- [ ] Le shell de navigation expose Arbres, Recherche, Sources, Activité, Paramètres.
- [ ] On peut créer un arbre, ajouter une personne, la retrouver par recherche.
- [ ] Une fiche personne expose identité, événements, chronologie, sources, assertions, médias, historique, commentaires.
- [ ] L'arbre affiche les familles (conjoints, enfants, demi-fratries).
- [ ] Les pages sont responsives et le mode clair/sombre est persistant.

## Sécurité & confidentialité

- [ ] Les mots de passe ne sont jamais stockés en clair (hachés scrypt).
- [ ] Les sessions sont des cookies httpOnly avec token haché.
- [ ] Les personnes vivantes sont protégées (badge + accès limité aux membres).
- [ ] L'export de portabilité RGPD est disponible.
- [ ] La suppression de compte ne détruit pas les arbres partagés.
- [ ] Les fichiers médias sont stockés hors base, servis sous permission, checksum d'intégrité.

## Performance

- [ ] La liste des personnes d'un arbre est paginée par curseur (chargement progressif).
- [ ] Un grand arbre (plusieurs centaines de personnes) se charge par paliers sans bloquer.