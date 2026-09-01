# Spécification généalogie V1 — transfert vers agent IA

**Date : 31 août 2026**  
**État : 263 blocs validés dans la session**

## 1. Règle de travail

L'utilisateur demande que seules les décisions nécessitant un véritable avis lui soient soumises. Pour les choix techniques ou fonctionnels suffisamment évidents, l'agent doit trancher et documenter sa décision. Une relecture globale du document final est prévue.

## 2. Principes structurants validés

1. `User` et `Person` sont totalement indépendants.
2. Les personnes sont liées aux arbres, pas aux utilisateurs.
3. Une même personne peut apparaître dans plusieurs arbres.
4. Les animaux sont exclus de la V1.
5. Le modèle de noms est culturellement neutre.
6. Les formes originales des noms sont conservées.
7. Les professions, titres et fonctions sont contextualisés.
8. Résidence, présence, adresse et lieu de travail sont distincts.
9. Études et diplômes sont distincts.
10. Conscription et participation à un conflit sont distinctes.
11. Religion et événements religieux sont distincts.
12. Migration et résidence sont distinctes.
13. Citoyenneté et lieu de naissance/résidence sont distincts.
14. Décès, funérailles et sépulture sont distincts.
15. Disparition n'est pas assimilée automatiquement à un décès.
16. Accusation n'est pas assimilée à une condamnation.
17. Héritier n'est pas automatiquement parent.
18. Occupant n'est pas automatiquement propriétaire.
19. `Source` et `Citation` sont distinctes.
20. Une source n'est pas une vérité absolue.
21. Les assertions contradictoires sont conservées.
22. Provenance documentaire et provenance applicative sont distinctes.
23. Les versions historiques importantes sont conservées.
24. Aucune fusion silencieuse de personnes.
25. Les permissions sont appliquées côté serveur.
26. La recherche, les notifications, les médias et les exports ne doivent jamais contourner les permissions.
27. Les personnes vivantes sont protégées par défaut.
28. L'arbre sert principalement à naviguer ; la fiche personne contient les détails.
29. Une nouvelle entité métier doit être justifiée par une vraie valeur généalogique ou documentaire.

## 3. Entités principales

Le modèle comprend notamment :

- `User`
- `Tree`
- `Person`
- `Family / Relation`
- `Event`
- `Place`
- `Source`
- `Citation`
- `Media`
- `Organization`
- `Property`
- `PersonalObject`
- `Research`
- `Task`
- `Membership`
- `Assertion`
- `Change / Version`
- `Notification`
- `Activity`

Les noms exacts peuvent être normalisés lors de la conception technique.

## 4. Personnes et noms

Une personne est une entité généalogique indépendante du compte utilisateur.

Modèle de nom proposé :

```text
Name
├── givenNames[]
├── surnameParts[]
├── prefix?
├── suffix?
├── displayForm
└── originalForm
```

Le modèle doit gérer les variantes culturelles, noms composés, particules, suffixes, patronymes multiples et éléments inconnus.

La forme historique originale doit rester disponible. La normalisation sert à la recherche et à l'affichage, pas à détruire l'information originale.

## 5. Événements et faits

Les événements utilisent un noyau commun :

```text
Event
├── type
├── date
├── place?
├── participants[]
├── description?
├── sources[]
├── media[]
├── notes[]
└── metadata
```

Les spécialisations couvrent notamment naissance, mariage, décès, funérailles, sépulture, résidence, migration, profession, formation, service militaire, religion, citoyenneté/naturalisation, événements administratifs, événements judiciaires, héritage/succession, activités économiques, propriété et participation à des organisations.

Les dates doivent pouvoir être approximatives, partielles ou représenter des intervalles.

## 6. Participants

```text
EventParticipation
├── event
├── person
├── role
├── sequence?
├── sources
└── notes
```

Les rôles dépendent du type d'événement. Un participant non identifié ne doit pas obligatoirement provoquer la création d'une personne artificielle.

## 7. Lieux

```text
Place
├── name
├── type
├── parentPlace?
├── coordinates?
├── startDate?
├── endDate?
├── historicalNames[]
└── sources[]
```

Les lieux sont hiérarchiques et temporels. Les changements de nom et de rattachement administratif sont conservés. Un lieu historique ne doit pas être réécrit avec sa situation actuelle.

## 8. Sources, citations et assertions

Une `Source` représente le document ou fonds. Une `Citation` représente l'emplacement précis dans cette source.

```text
Source
 ↓
Citation
 ↓
Assertion
```

Une assertion peut être représentée par :

```text
Assertion
├── subject
├── predicate
├── value
├── date?
├── source
├── citation
├── confidence?
└── notes
```

Les contradictions entre sources sont conservées au lieu d'être écrasées.

Niveaux de confiance possibles :

```text
UNKNOWN
LOW
MEDIUM
HIGH
```

La confiance ne doit pas être déduite uniquement du type de source.

## 9. Provenance et versionnement

La provenance documentaire répond à « d'où vient cette information ? ». La provenance applicative répond à « qui a modifié quoi et quand ? ».

```text
Change
├── actor
├── timestamp
├── action
├── object
├── previousValue?
├── newValue?
└── reason?
```

Les imports possèdent leur provenance :

```text
Import
├── sourceFile
├── importedAt
├── importedBy
├── importerVersion
└── mappingVersion
```

Une restauration crée une nouvelle version. Les suppressions logiques sont distinctes des purges définitives.

## 10. Corbeille et suppression

États :

```text
ACTIVE
DELETED
PURGED
```

Une suppression d'un objet partagé ne doit pas détruire automatiquement les données encore utilisées ailleurs.

La purge définitive doit respecter les dépendances, l'audit, les contraintes légales et la politique de conservation.

## 11. Médias

```text
Media
├── type
├── filename
├── mimeType
├── size
├── checksum
├── storageReference
├── title?
├── date?
├── place?
├── description?
├── visibility
├── sensitivity
└── metadata
```

Types :

```text
PHOTO
DOCUMENT
SCAN
AUDIO
VIDEO
PDF
OTHER
```

Le média et la source sont distincts. Un scan peut représenter une source.

Les originaux doivent être conservés lorsqu'ils sont stockés. Les miniatures et dérivés sont distincts. Les métadonnées EXIF sont soumises aux règles de confidentialité.

## 12. Import / export

Formats prévus :

```text
GEDCOM
JSON
CSV
ZIP
```

Pipeline d'import :

```text
Fichier
 ↓
Analyse
 ↓
Détection du format
 ↓
Validation
 ↓
Prévisualisation
 ↓
Mapping
 ↓
Détection des doublons
 ↓
Proposition d'import
 ↓
Confirmation
 ↓
Création
```

Les doublons sont proposés, jamais fusionnés automatiquement.

Chaque import doit être identifiable et pouvoir être annulé/rollbacké.

L'export doit pouvoir être complet ou partiel et respecter les permissions.

Le JSON natif doit préserver au mieux la richesse du modèle. GEDCOM peut nécessiter des pertes de représentation ; celles-ci doivent être signalées.

## 13. Recherche

La recherche globale couvre :

- personnes ;
- relations ;
- événements ;
- lieux ;
- sources ;
- citations ;
- médias ;
- organisations ;
- propriétés.

Elle supporte la recherche exacte, partielle, normalisée et les variantes orthographiques.

Filtres combinables :

```text
nom
prénom
date
période
lieu
profession
relation
source
statut
sensibilité
arbre
```

La recherche peut être limitée à un arbre ou une branche.

Les permissions sont filtrées avant l'affichage.

## 14. Arbre et visualisations

L'arbre doit permettre :

- ancêtres ;
- descendants ;
- personne centrale ;
- expansion/réduction des branches.

Vues prévues :

1. arbre vertical ;
2. arbre horizontal ;
3. vue familiale centrée ;
4. vue chronologique ;
5. vue des relations.

Le système doit supporter unions multiples, familles recomposées, adoption, relations incertaines, demi-fratries et personnes présentes dans plusieurs arbres.

Pour les grands arbres :

- chargement progressif ;
- branches à la demande ;
- virtualisation.

La fiche personne contient les détails complets ; l'arbre n'est pas destiné à afficher toutes les informations simultanément.

## 15. Collaboration

Rôles :

```text
OWNER
ADMIN
CONTRIBUTOR
READER
CUSTOM
```

Permissions possibles :

```text
voir
créer
modifier
fusionner
supprimer
exporter
gérer les sources
gérer les membres
```

La collaboration est organisée autour des arbres.

Les modifications concurrentes sont gérées par versionnement.

Des commentaires peuvent être associés aux données sans modifier directement les faits généalogiques.

## 16. Sécurité et confidentialité

Niveaux de visibilité :

```text
PRIVATE
TREE_MEMBERS
PUBLIC
```

Données sensibles notamment :

- personnes vivantes ;
- adresses précises ;
- coordonnées ;
- informations financières ;
- causes de décès ;
- documents d'identité ;
- données judiciaires sensibles ;
- métadonnées de localisation.

Les permissions sont vérifiées côté serveur :

```text
requête
 ↓
authentification
 ↓
autorisation
 ↓
filtrage
 ↓
réponse
```

Chiffrement en transit et au repos. Les secrets sont séparés des données applicatives.

Actions sensibles auditées.

## 17. Comptes

```text
User
├── id
├── email
├── displayName?
├── status
├── createdAt
└── preferences
```

Authentification V1 :

- e-mail ;
- mot de passe ;
- vérification e-mail ;
- récupération ;
- déconnexion des sessions.

Les mots de passe ne sont jamais stockés en clair.

Statuts :

```text
ACTIVE
SUSPENDED
DISABLED
DELETED
```

La suppression d'un compte ne supprime pas les données généalogiques.

Le 2FA peut être supporté.

## 18. Notifications et activité

Types :

```text
INVITATION
MENTION
COMMENT
COLLABORATION
IMPORT_COMPLETED
IMPORT_CONFLICT
MERGE_REVIEW
PERMISSION_CHANGE
EXPORT_COMPLETED
SECURITY_ALERT
```

Canaux V1 :

```text
in-app
e-mail
```

Une activité décrit ce qui s'est passé. Une notification est ce qui doit être porté à l'attention de l'utilisateur.

Les notifications peuvent être regroupées et ne doivent jamais révéler une information devenue inaccessible.

## 19. UX

Principes :

- responsive ;
- ordinateur/tablette/mobile ;
- navigation simple ;
- accès rapide à une personne ;
- formulaires progressifs ;
- distinction claire information/source/incertitude/commentaire ;
- confirmation des actions destructives ;
- annulation/restauration lorsque possible ;
- états de chargement et d'erreur explicites ;
- accessibilité ;
- navigation clavier ;
- prise en charge des arbres volumineux.

Navigation principale proposée :

```text
Arbres
Recherche
Sources
Activité
Paramètres
```

Fiche personne :

```text
Identité
Relations
Événements
Résidences
Professions
Sources
Médias
Notes
Historique
```

## 20. Audit

Événements à auditer notamment :

```text
création
modification
fusion
restauration
suppression
purge
changement de permission
publication
dépublication
export
login
logout
failed_login
password_change
account_recovery
session_revocation
```

L'audit ne doit pas devenir une source inutile de duplication de données sensibles.

# 21. Points restant à arbitrer

## Architecture technique

- stack frontend ;
- stack backend ;
- ORM ;
- SGBD ;
- stockage objet ;
- moteur de recherche ;
- hébergement ;
- monolithe modulaire ou services ;
- API REST/GraphQL/autre ;
- cache ;
- traitement asynchrone.

## Modèle de données final

- schéma SQL ;
- identifiants ;
- polymorphisme des événements ;
- représentation exacte des dates ;
- inconnus/nulls ;
- intervalles ;
- relations complexes.

## Relations complexes

- distinction exacte biologique/légale/sociale ;
- adoption ;
- parenté supposée ;
- donneurs/parents génétiques si pertinents ;
- relations sans conjoint ;
- degrés de certitude.

## Fusion et dédoublonnage

- algorithme de matching ;
- seuils ;
- interface de comparaison ;
- règles de résolution des conflits ;
- réversibilité ;
- comportement sur sources/assertions.

## Dates

- calendriers historiques ;
- dates avant/après ;
- dates partielles ;
- intervalles ;
- affichage international.

## GEDCOM

- version supportée ;
- extensions ;
- mapping ;
- données non représentables ;
- stratégie de round-trip.

## OCR / IA documentaire

À arbitrer : présence et profondeur en V1 de :

- OCR ;
- transcription ;
- comparaison scan/transcription ;
- extraction de personnes ;
- extraction d'événements ;
- suggestions IA.

Toute sortie IA doit rester une proposition et non une vérité automatique.

## Recherche

À finaliser :

- fuzzy matching ;
- recherche phonétique ;
- plein texte ;
- recherche géographique ;
- indexation des sources ;
- recherche par période.

## Cartographie

- V1 ou V2 ;
- fournisseur ;
- géocodage ;
- frontières historiques ;
- confidentialité des coordonnées.

## Internationalisation

- langues V1 ;
- formats de dates ;
- noms ;
- pluriels ;
- traduction des types ;
- caractères non latins.

## RGPD

À spécifier :

- base légale ;
- consentement ;
- accès ;
- rectification ;
- effacement ;
- portabilité ;
- conservation ;
- sauvegardes ;
- registre des traitements ;
- localisation.

## Sauvegardes

- fréquence ;
- rétention ;
- chiffrement ;
- réplication ;
- restauration point-in-time ;
- tests de restauration ;
- reprise après sinistre.

## Scalabilité

- taille maximale cible d'un arbre ;
- nombre de personnes ;
- utilisateurs ;
- volumétrie média ;
- requêtes simultanées ;
- indexation ;
- partitionnement.

## API

- protocole ;
- authentification ;
- versionnement ;
- pagination ;
- rate limiting ;
- webhooks ;
- permissions.

## Administration

- console admin ;
- modération ;
- abus ;
- support ;
- blocage ;
- logs ;
- signalements.

## Monétisation

Non défini :

- gratuit ;
- freemium ;
- abonnement ;
- stockage payant ;
- limites.

Ne pas coupler l'architecture à une décision de monétisation non prise.

## Déploiement

- local ;
- staging ;
- production ;
- CI/CD ;
- migrations ;
- secrets ;
- observabilité ;
- monitoring ;
- alerting.

## Tests

- unitaires ;
- intégration ;
- E2E ;
- import/export ;
- permissions ;
- confidentialité ;
- concurrence ;
- performance ;
- restauration.

## Critères d'acceptation

Un jeu complet de critères d'acceptation doit être produit avant la livraison V1.

# 22. Ordre recommandé de reprise par l'agent

```text
1. Lire cette spécification.
2. Identifier les décisions ouvertes réellement bloquantes.
3. Ne poser que les questions nécessaires.
4. Proposer l'architecture technique.
5. Stabiliser le modèle de données.
6. Définir les contrats API.
7. Implémenter le cœur généalogique.
8. Implémenter sources/citations/assertions.
9. Implémenter provenance/versionnement.
10. Implémenter permissions/sécurité.
11. Implémenter import/export.
12. Implémenter médias.
13. Implémenter recherche.
14. Implémenter visualisations.
15. Implémenter collaboration.
16. Tester.
17. Auditer confidentialité et permissions.
18. Faire la revue de cohérence finale.
```

Ne pas commencer par une interface graphique complète avant stabilisation du modèle de données et des règles de permissions.

# 23. Checklist V1

État au 1er septembre 2026 (fin des itérations) : cases cochées = implémenté et testé.

## Données

- [x] Person ≠ User
- [x] Personnes liées aux arbres
- [x] Noms culturellement neutres
- [x] Formes originales conservées
- [x] Dates incertaines
- [ ] Lieux historiques (coordonnées/historique de noms → V2 ; hiérarchie implémentée)
- [x] Événements spécialisés
- [x] Assertions
- [x] Contradictions
- [x] Sources/Citations distinctes

## Historique

- [ ] Provenance documentaire (imports tracés, pas encore de lien source→fait systématique)
- [x] Provenance applicative
- [x] Versionnement
- [x] Restauration
- [ ] Fusion traçable (détection de doublons proposée, fusion manuelle → V2)
- [x] Corbeille
- [x] Purge contrôlée (RGPD)

## Sécurité

- [x] Permissions serveur
- [x] Données sensibles protégées (badge vivant, accès membres)
- [x] Personnes vivantes protégées
- [x] Médias protégés (fichiers hors base, servis sous permission)
- [x] Exports filtrés (permission EXPORT)
- [x] Recherche filtrée (arbres membres uniquement)
- [x] Audit (Changes)
- [ ] Chiffrement au repos (hors périmètre V1 local ; transit HTTPS à la mise en prod)

## Interopérabilité

- [x] GEDCOM import
- [x] GEDCOM export
- [x] JSON
- [x] CSV
- [ ] ZIP (bundling multi-fichiers → V2)
- [x] Prévisualisation
- [x] Rollback

## Collaboration

- [x] Rôles
- [x] Permissions
- [ ] Conflits concurrents (versionnement, résolution → V2)
- [x] Historique
- [x] Commentaires
- [ ] Invitations (ajout par e-mail de comptes existants ; envoi d'e-mail → V2)

## Médias

- [x] Originaux
- [ ] Dérivés (miniatures → V2)
- [x] Checksum
- [ ] Métadonnées (EXIF → V2)
- [x] Stockage abstrait
- [x] Confidentialité

## UX

- [x] Responsive
- [x] Recherche
- [x] Arbre
- [x] Fiche personne
- [x] Chronologie
- [x] Incertitude
- [ ] Accessibilité avancée (audit complet → V2 ; focus visible et labels présents)

# 24. État du transfert

**263 blocs ont été explicitement validés dans la session précédente.**

Le prochain sujet de conception prévu est :

> **Bloc 264 — Fusion et détection des personnes en doublon**

La règle de suite est :

> **Ne solliciter l'utilisateur que pour les vrais arbitrages. Pour le reste, prendre la décision la plus robuste, la documenter et continuer.**

Avant livraison définitive, effectuer une revue transversale de toute la spécification afin de détecter contradictions, doublons, oublis et incohérences entre modèle métier, permissions, versionnement, import/export, UX et sécurité.
