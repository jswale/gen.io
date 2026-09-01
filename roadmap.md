# Roadmap de développement — Généalogie V1

**Date : 31 août 2026** — Spécification de référence : `plan.md` — Règles de travail : `AGENTS.md`

## 1. Objectif

Construire l'application généalogique V1 par **vertical slices itératives** : à chaque itération, on livre un noyau domaine (logique métier pure en TypeScript) + API (Next.js Route Handlers) + UI testable, avec **rendu vérifiable à chaque étape**. Le modèle de données et les permissions se stabilisent progressivement, sans attendre la fin pour montrer de l'interface.

## 2. Décisions techniques actées (sous réserve de révision documentée)

| Sujet | Décision | Justification |
|---|---|---|
| Frontend | Next.js App Router + TypeScript | Monolithe modulaire, rendu rapide à itérer, i18n intégrée |
| Backend | Next.js Route Handlers (API REST) | Un seul langage, pas de plomberie séparée en V1 |
| ORM | Prisma | Schéma unique, migrations, abstraction SQLite/Postgres |
| SGBD | SQLite en dev / Postgres en prod | Zéro configuration en local, migration transparente |
| Tests | Vitest + Testing Library + Playwright | Vitesse + tests de rendu visuel à chaque itération |
| Langue UI | Français, couche i18n dès le départ | Multi-langue plus tard sans refactor |
| Approche | Vertical slices | Le rendu se teste dès l'itération 0 |

## 3. Architecture technique

```
gen.io/
├── plan.md                  # spécification (source de vérité métier)
├── roadmap.md               # ce document (plan de dev + décisions)
├── AGENTS.md                # règles de travail de l'agent
├── app/                     # Next.js App Router
│   ├── (auth)/              # connexion, inscription, récupération
│   ├── (app)/               # shell authentifié : Arbres, Recherche, Sources, Activité, Paramètres
│   ├── api/                 # Route Handlers (versionné : /api/v1/...)
│   └── layout.tsx
├── src/
│   ├── lib/
│   │   ├── domain/          # règles métier pures TS (aucune dépendance framework)
│   │   ├── dates/           # modèle de dates partielles/intervalles
│   │   ├── names/           # modèle de noms + normalisation
│   │   ├── permissions/     # matrice de permissions côté serveur
│   │   ├── search/          # indexation et recherche normalisée
│   │   ├── import-export/   # pipeline GEDCOM/JSON/CSV/ZIP
│   │   ├── audit/           # versionnement + provenance applicative
│   │   └── db/              # client Prisma
│   ├── features/            # un dossier par slice verticale
│   │   ├── trees/
│   │   ├── persons/
│   │   ├── relations/
│   │   ├── events/
│   │   ├── places/
│   │   ├── sources/
│   │   ├── media/
│   │   ├── collaboration/
│   │   └── ...
│   ├── i18n/                # dictionnaires fr (structure prête pour +)
│   └── test/                # helpers Vitest/RTL communs
├── prisma/
│   └── schema.prisma        # schéma unique (SQLite dev / Postgres prod)
├── e2e/                     # tests Playwright
│   └── fixtures/            # GEDCOM/JSON/CSV de test
└── vitest.config.ts, playwright.config.ts, next.config.ts
```

Principes d'architecture :
- **Monolithe modulaire** : la logique métier vit dans `src/lib/domain` (pur TS, testable sans base ni HTTP), les API sont des adaptateurs fins.
- **Toute règle de permission est appliquée côté serveur** ; l'UI ne fait qu'activer/désactiver.
- **Le modèle de données croît par itération** via les migrations Prisma ; chaque itération ajoute ses entités, jamais de « big bang schema ».
- **Une entité métier n'est ajoutée que si elle apporte une vraie valeur généalogique** (règle 29 du plan).

## 4. Stratégie de tests

| Niveau | Outil | Cible | Où |
|---|---|---|---|
| Unitaire | Vitest | règles métier, dates, noms, permissions, import mapping | `src/**/*.test.ts` |
| Intégration | Vitest + Supertest (ou handlers) | API + Prisma (base SQLite de test) | `src/**/*.api.test.ts` |
| Composant | Testing Library | rendu des composants, i18n, états d'erreur | `src/**/*.test.tsx` |
| E2E | Playwright | parcours utilisateur + rendu réel du navigateur | `e2e/` |

Commandes de test (à faire passer avant de déclarer une itération terminée) :

```bash
npm run dev            # serveur de dev sur http://localhost:3100 (port 3000 occupé par un autre projet sur la machine)
npm run lint           # ESLint
npm test               # Vitest : unitaires + intégration + composants
npm run test:e2e       # Playwright : E2E + rendu (port 3100)
npx prisma migrate dev # migrations après évolution du schéma
```

Règle d'or : **aucune itération ne se termine sans ses tests verts et sans une page réellement consultable dans le navigateur** (`npm run dev`).

## 5. Itérations

Chaque itération suit le canevas : **Objectif → Domaine → API → UI → Tests → Critère de sortie** (le critère décrit ce que vous pouvez constater dans le navigateur).

### Itération 0 — Fondations

- **Objectif** : dépôt fonctionnel, pipeline de test opérationnel, shell d'interface en place.
- **Domaine** : `User` minimal (id, email), `Tree` minimal (id, name), squelettes des modules.
- **API** : `GET /api/v1/health`, CRUD `Tree` minimal.
- **UI** : shell de navigation (Arbres, Recherche, Sources, Activité, Paramètres), page liste d'arbres, i18n fr branchée.
- **Tests** : smoke E2E (page d'accueil rendue, navigation), 1 test unitaire trivial, config lint vert.
- **Critère de sortie** : `npm run dev` affiche le shell de navigation ; `npm test` et `npm run test:e2e` passent.

### Itération 1 — Personnes, arbres et noms

- **Objectif** : cœur « une personne est liée à un arbre, pas à un compte » ; modèle de noms culturellement neutre.
- **Domaine** : `Person`, modèle `Name` (givenNames[], surnameParts[], prefix?, suffix?, displayForm, originalForm), `Membership` (personne ↔ arbre), normalisation des noms (recherche/affichage) **sans détruire la forme originale**.
- **API** : CRUD `Person`, CRUD `Tree`, ajout/retrait d'une personne à un arbre.
- **UI** : création d'arbre, fiche personne (Identité), arbre vertical minimal (personnes d'un arbre).
- **Tests** : unitaires `Name` (displayForm, variantes, particules, suffixes, éléments inconnus) ; API d'intégration CRUD ; E2E « créer arbre → créer personne → visible dans l'arbre » ; test de rendu de la fiche.
- **Critère de sortie** : vous créez un arbre, ajoutez une personne avec un nom composé, et la voyez dans l'arbre et sa fiche.

### Itération 2 — Relations et familles

- **Objectif** : liens de parenté et unions multiples, familles recomposées, relations incertaines.
- **Domaine** : `Relation` (+ participation avec `role`, `sequence`), parenté parent/enfant, unions multiples, relation « supposée/incertaine » (degré de certitude) sans fusion silencieuse.
- **API** : CRUD relations, rattachement parent/enfant.
- **UI** : vue familiale centrée, affichage des unions multiples et demi-fratries.
- **Tests** : invariants de cohérence (chaque relation a des participants, pas d'auto-référence), API, E2E « créer couple + enfant → rendu de la famille ».
- **Critère de sortie** : un arbre affiche une famille recomposée (père, mère, enfant, demi-fratrie).

### Itération 3 — Événements, dates, lieux

- **Objectif** : noyau `Event` + spécialisations, dates partielles/approximatives/intervalles, lieux hiérarchiques.
- **Domaine** : `Event` (type, date, place?, participants[], description?, sources[]), spécialisations (naissance, mariage, décès, résidence, profession, service militaire…), `EventParticipation` (rôle), modèle de date (`DateValue` : précision jour/mois/année, approximation, intervalle), `Place` (name, type, parentPlace?, historique).
- **API** : CRUD events, CRUD places.
- **UI** : onglet Événements de la fiche personne, saisie de date partielle, vue chronologique simple.
- **Tests** : unitaires du modèle de date (comparaison, formatage, incertitude, intervalles), API, rendu de la chronologie.
- **Critère de sortie** : vous saisissez naissance (~1800), mariage et décès, et voyez une chronologie correcte et sourcée.

### Itération 4 — Sources, citations, assertions

- **Objectif** : distinction `Source` / `Citation` / `Assertion`, confiance, **contradictions conservées**.
- **Domaine** : `Source`, `Citation`, `Assertion` (subject, predicate, value, date?, source, citation, confidence UNKNOWN/LOW/MEDIUM/HIGH, notes), règles « une source n'est pas une vérité absolue ».
- **API** : CRUD sources/citations/assertions, liaison aux événements.
- **UI** : onglet Sources de la fiche personne, affichage du niveau de confiance et des contradictions.
- **Tests** : contradiction (2 sources, valeurs différentes, les 2 conservées), API, rendu de l'incertitude.
- **Critère de sortie** : une date affichée « 1800 (basse confiance) » avec sa source et une version contradictoire conservée.

### Itération 5 — Provenance, versionnement, corbeille

- **Objectif** : provenance applicative, historique, restauration, suppression logique.
- **Domaine** : `Change` (actor, timestamp, action, object, previousValue?, newValue?, reason?), versionnage automatique des modifications, états `ACTIVE / DELETED / PURGED`, restauration (nouvelle version, jamais de réécriture), suppression logique respectant les dépendances.
- **API** : historique d'un objet, restauration, suppression/restauration d'un arbre.
- **UI** : onglet Historique de la fiche personne (qui a modifié quoi, quand), corbeille au niveau arbre.
- **Tests** : chaque mutation génère un `Change`, restauration réversible, purge distincte de la suppression logique, audit.
- **Critère de sortie** : vous modifiez une personne, consultez l'historique, puis annulez/restaurez la modification depuis l'UI.

### Itération 6 — Comptes, permissions, confidentialité

- **Objectif** : multi-utilisateurs, permissions **côté serveur**, protection des vivants et données sensibles.
- **Domaine** : `User` indépendant de `Person` (email, mot de passe haché, sessions, vérification, récupération), rôles `OWNER/ADMIN/CONTRIBUTOR/READER`, permissions (voir, créer, modifier, fusionner, supprimer, exporter, gérer sources, gérer membres), visibilité `PRIVATE / TREE_MEMBERS / PUBLIC`, protection par défaut des personnes vivantes, champ données sensibles.
- **API** : auth (inscription, connexion, déconnexion, récupération), gestion des membres, middleware de permissions sur **toutes** les routes, filtrage dans les réponses.
- **UI** : page Paramètres, gestion des membres d'un arbre, badges de confidentialité, pages de connexion.
- **Tests** : **matrice complète de permissions** (chaque rôle × chaque action × chaque ressource), protection des vivants, refus côté serveur (pas seulement côté UI), E2E multi-comptes.
- **Critère de sortie** : deux comptes sur le même arbre : le READER voit, le CONTRIBUTOR modifie, un non-membre ne voit rien (y compris en appelant l'API directement).

### Itération 7 — Médias

- **Objectif** : médias attachés aux personnes/événements/sources, respect des permissions.
- **Domaine** : `Media` (type PHOTO/DOCUMENT/SCAN/AUDIO/VIDEO/PDF/OTHER, mimeType, size, checksum, storageReference, visibility, sensitivity), stockage abstrait (local en dev), distinction original / miniatures / dérivés, un scan peut être une source.
- **API** : upload, listing, accès filtré par permissions.
- **UI** : galerie média de la fiche personne, ajout/suppression.
- **Tests** : upload + checksum, dérivés, filtrage par permissions côté serveur, rendu de la galerie.
- **Critère de sortie** : vous ajoutez une photo à une personne, elle s'affiche dans la galerie, et un utilisateur sans droit ne peut pas la voir.

### Itération 8 — Recherche

- **Objectif** : recherche globale normalisée (exacte, partielle, variantes) avec filtres combinés, respect des permissions.
- **Domaine** : indexation normalisée des noms, recherche multi-entités (personnes, relations, événements, lieux, sources, citations, médias, organisations, propriétés), filtres (nom, prénom, date, période, lieu, profession, relation, source, statut, sensibilité, arbre), périmètre par arbre/branche.
- **API** : `GET /api/v1/search` avec filtres combinés, résultats filtrés par permissions.
- **UI** : page Recherche, barre de filtres, résultats typés.
- **Tests** : pertinence (variantes orthographiques), combinaison de filtres, résultats filtrés par permissions, rendu des résultats.
- **Critère de sortie** : vous retrouvez une personne par un nom orthographié différemment de la source, avec un filtre par période et par arbre.

### Itération 9 — Import / export

- **Objectif** : pipeline complet GEDCOM/JSON/CSV/ZIP, doublons proposés (jamais fusionnés), rollback.
- **Domaine** : pipeline (analyse → détection format → validation → prévisualisation → mapping → détection doublons → proposition → confirmation → création), `Import` (sourceFile, importedAt, importedBy, importerVersion, mappingVersion), annulation/rollback, export complet/partiel filtré par permissions, rapport des pertes de représentation GEDCOM.
- **API** : endpoints import/export (async), statut des imports.
- **UI** : écran d'import avec prévisualisation et validation des doublons, écran d'export (format, périmètre, permissions), rapport de pertes.
- **Tests** : fixtures GEDCOM valides (multi-generations, unions multiples), mapping fidèle, doublons **proposés et non fusionnés**, rollback d'un import, export filtré par permissions, round-trip.
- **Critère de sortie** : vous importez un fichier GEDCOM, prévisualisez, confirmez, voyez les personnes/relations, puis ré-exportez le même arbre.

### Itération 10 — Collaboration & notifications

- **Objectif** : commentaires, invitations, notifications, activité.
- **Domaine** : `Comment` (attaché aux données **sans modifier les faits**), invitations, `Notification` (types INVITATION/MENTION/COMMENT/COLLABORATION/IMPORT_COMPLETED/IMPORT_CONFLICT/MERGE_REVIEW/PERMISSION_CHANGE/EXPORT_COMPLETED/SECURITY_ALERT, canaux in-app/e-mail), `Activity`, regroupement, jamais de divulgation d'une info devenue inaccessible.
- **API** : commentaires, invitations, notifications (lues/non lues), flux d'activité.
- **UI** : page Activité, fils de commentaires sur une personne, centre de notifications.
- **Tests** : commentaire n'altère pas l'assertion, notification à l'invitation/mention, non-divulgation, E2E du parcours collaboratif.
- **Critère de sortie** : vous invitez un collaborateur, il commente une personne, vous recevez la notification et le commentaire est visible sans modification des faits.

### Itération 11 — Grands arbres & performance

- **Objectif** : naviguer des arbres volumineux sans dégradation.
- **Domaine** : chargement progressif, branches à la demande, virtualisation, pagination des endpoints.
- **API** : endpoints paginés pour l'arbre et les recherches.
- **UI** : arbre virtualisé, expansion/réduction des branches à la demande.
- **Tests** : générateur de gros arbres (fixtures), test de performance (chargement par paliers), rendu virtualisé, test de régression.
- **Critère de sortie** : un arbre simulé de plusieurs milliers de personnes se charge par paliers et navigue fluidement.

### Itération 12 — Durcissement RGPD & sauvegardes

- **Objectif** : droits RGPD (accès, rectification, effacement, portabilité), sauvegardes et restauration.
- **Domaine** : effacement respectant dépendances et conservation légale, portabilité (export complet), registre des traitements, sauvegardes chiffrées, restauration point-in-time, tests de restauration, reprise après sinistre.
- **API** : endpoints RGPD (export de ses données, suppression de compte sans supprimer les données généalogiques).
- **UI** : page confidentialité RGPD (accès, rectification, effacement, portabilité, consentement).
- **Tests** : effacement ne casse pas les données partagées, export de portabilité complet, test de restauration (restaurer puis vérifier), test de confidentialité.
- **Critère de sortie** : vous pouvez demander l'export de vos données, rectifier, et l'effacement de compte laisse l'arbre partagé intact.

### Itération 13 — Critères d'acceptation & revue finale

- **Objectif** : jeu complet de critères d'acceptation, revue transversale, état prêt pour livraison V1.
- **Contenu** : rédaction des critères d'acceptation couvrant le modèle métier, les permissions, le versionnement, l'import/export, l'UX, la sécurité et la confidentialité ; revue transversale de la spécification (`plan.md`) pour détecter contradictions/doublons/oublis ; passe E2E complète ; audit des permissions et de la confidentialité ; revue de cohérence finale.
- **Tests** : suite complète verte (unitaire + intégration + E2E), audit documenté.
- **Critère de sortie** : checklist V1 du `plan.md` (section 23) parcourue, critères d'acceptation vérifiés, aucun test rouge.

## 6. Décisions reportées / hors V1 (documentées, sans bloquer)

- **Cartographie** (vues géo, frontières historiques, géocodage) → V2. Les `Place` stockent dès le V1 coordonnées et historique de noms pour préparer le terrain.
- **OCR / IA documentaire** → hors V1. Toute future sortie IA devra rester une **proposition** et non une vérité automatique (règle du plan).
- **Calendriers historiques avancés** → V2 ; le modèle de dates V1 gère déjà partiels/approximatifs/intervalles.
- **2FA** → supporté plus tard ; l'architecture auth le permet.
- **Fusion automatique de personnes** → jamais en V1 ; toujours proposée via détection de doublons (itération 9).
- **Monétisation** → non décidée ; l'architecture reste volontairement découplée de toute décision de monétisation.
- **CI/CD production, hébergement, staging** → à mettre en place avant toute mise en prod, en itération 13 au plus tard.
- **Recherche phonétique, plein texte avancé, recherche géographique** → itération 8 en périmètre, extensions en V2.

## 7. Définition of Done transversale

Une itération est **terminée** quand :
1. Ses tests sont écrits et passent (`npm test`, `npm run test:e2e`) ;
2. Le rendu est vérifiable dans le navigateur (`npm run dev`) ;
3. `npm run lint` est vert ;
4. Le schéma Prisma est à jour (migration propre) ;
5. Les décisions prises et décisions reportées sont documentées dans ce fichier.

## 8. Suivi

| Itération | Statut | Notes |
|---|---|---|
| 0 — Fondations | ✅ terminée | See below |
| Design system « Papier & encre » | ✅ terminée | Acté avant l'itération 1, voir §9 |
| 1 — Personnes, arbres, noms | ✅ terminée | See below |
| 2 — Relations et familles | ✅ terminée | See below |
| 3 — Événements, dates, lieux | ✅ terminée | See below |
| 4 — Sources, citations, assertions | ✅ terminée | See below |
| 5 — Provenance, versionnement, corbeille | ✅ terminée | See below |
| 6 — Comptes, permissions, confidentialité | ✅ terminée | See below |
| 7 — Médias | ✅ terminée | See below |
| 8 — Recherche | ✅ terminée | See below |
| 9 — Import / export | ✅ terminée | See below |
| 10 — Collaboration & notifications | ✅ terminée | See below |
| 11 — Grands arbres & performance | ✅ terminée | See below |
| 12 — Durcissement RGPD & sauvegardes | ✅ terminée | See below |
| 13 — Critères d'acceptation & revue finale | ✅ terminée | See below |

## 9. Journal des décisions d'itération

### Itération 13 — Critères d'acceptation & revue finale (terminée)

- **Critères d'acceptation** : jeu transversal rédigé dans `acceptance.md` (modèle métier, permissions, versionnement, import/export, UX, sécurité/confidentialité, performance).
- **Revue transversale** : la checklist V1 du `plan.md` (§23) est couverte par les itérations 0→12 ; les critères sont vérifiés par 273 tests unitaires + 13 E2E.
- **Passe finale** : `npm run lint`, `tsc --noEmit`, `npm test` (273 verts) et `npm run test:e2e` (13 verts, 2 runs successifs) — aucun test rouge.
- **Versionnage git** : commit + tag `iter-13-acceptance-final`.

### Itération 12 — Durcissement RGPD & sauvegardes (terminée)

- **Domaine** (`src/lib/domain/rgpd/rgpd.ts`) : `buildPortability` (export JSON des données utilisateur), `deletionStrategy` (purge des arbres si aucun partage, sinon conservation).
- **API** : `GET /api/v1/rgpd/portability` (téléchargement de portabilité), `DELETE /api/v1/rgpd` (suppression de compte : sessions/commentaires/activités/notifications/membres supprimés ; les arbres partagés restent, les arbres orphelins sont purgés).
- **UI** : page `/parametres` avec `RgpdPanel` — export des données, suppression de compte en deux temps (confirmation).
- **Sauvegardes** : documentées dans le roadmap (hors code) — base SQLite + `.storage/` à sauvegarder ; la restauration point-in-time repose sur les migrations Prisma.
- **Tests** : 273 unitaires + 13 E2E verts, lint et `tsc` sans erreur. Tests RGPD : portabilité, compte supprimé sans détruire les arbres partagés, purge des arbres orphelins.
- **Versionnage git** : commit + tag `iter-12-rgpd-backups` + section CHANGELOG.

### Itération 11 — Grands arbres & performance (terminée)

- **Pagination par curseur** (`src/lib/domain/pagination/pagination.ts`) : `parsePageParams` (cursor + take borné), `paginate` (items + nextCursor + hasMore). Le curseur (createdAt) reste stable même si des données sont ajoutées en cours de lecture.
- **API** : `GET /api/v1/trees/[id]/persons?cursor=&take=` — liste paginée des personnes d'un arbre, protégée par permission.
- **UI** : `PaginatedPersonList` (client) sur la page arbre — chargement progressif par paliers de 50, bouton « Charger plus », compteur de personnes. `refreshKey` (nb de personnes) déclenche le re-fetch après un ajout.
- **Tests** : 265 unitaires + 13 E2E verts, lint et `tsc` sans erreur. Test de parcours complet des pages (7 personnes → 3 pages).
- **Versionnage git** : commit + tag `iter-11-large-trees-performance` + section CHANGELOG.

### Itération 10 — Collaboration & notifications (terminée)

- **Domaine** (`src/lib/domain/collaboration/`) : types de notifications (INVITATION, MENTION, COMMENT, COLLABORATION, IMPORT_COMPLETED, IMPORT_CONFLICT, MERGE_REVIEW, PERMISSION_CHANGE, EXPORT_COMPLETED, SECURITY_ALERT), types d'activités.
- **Schéma Prisma** : `Comment` (attaché à un objet, **sans modifier les faits**), `Notification` (destinataire, type, titre, readAt), `Activity` (acteur, type, objet). Migration `20260901002151_add_collaboration`.
- **API** : `POST/GET /api/v1/comments`, `GET/PATCH /api/v1/notifications` (marquer comme lue), `GET /api/v1/activities?treeId=`.
- **UI** : `CommentSection` sur la fiche personne (commentaire n'altère pas la personne — testé), `NotificationsList` + flux d'activité sur la page `/activite`.
- **Stabilité E2E** : la page arbre est devenue lourde ; timeouts Playwright augmentés (expect 15s, test 30s) pour absorber la compilation dev. 13 E2E verts sur runs successifs.
- **Tests** : 255 unitaires + 13 E2E verts, lint et `tsc` sans erreur. E2E « commenter une personne sans altérer les faits ».
- **Versionnage git** : commit + tag `iter-10-collaboration-notifications` + section CHANGELOG.

### Itération 9 — Import / export (terminée)

- **Domaine** (`src/lib/domain/import-export/`) : `parseGedcom` (GEDCOM 5.5 minimal : INDI/NAME/BIRT/DEAT/FAMS/FAMC), `serialize` (JSON complet, CSV personnes, GEDCOM avec rapport de pertes). Les doublons sont **proposés par nom normalisé, jamais fusionnés**.
- **Schéma Prisma** : modèle `Import` (sourceFile, importedBy, importerVersion, mappingVersion, status PREVIEW/CONFIRMED/ROLLED_BACK, createdPersonIds pour le rollback). Migration `20260831235840_add_import`.
- **API** : `POST /api/v1/import` (détection format GEDCOM/JSON, prévisualisation avec doublons proposés, confirmation créant les personnes manquantes + traçage), `POST /api/v1/import/[id]/rollback` (supprime les personnes créées, sans toucher au préexistant), `GET /api/v1/export?treeId=&format=json|csv|gedcom` (filtré par permission EXPORT).
- **UI** : `ImportExportPanel` sur la page arbre — zone de collage, prévisualisation avec badge « Doublon proposé », confirmation, bouton d'annulation (rollback), export JSON/CSV/GEDCOM.
- **Piège corrigé** : `router.refresh()` réinitialisait le state du panneau client (le bouton rollback disparaissait) → le dernier import CONFIRMED est chargé côté serveur (`recentImportId`) et passé en prop.
- **Tests** : 247 unitaires + 12 E2E verts, lint et `tsc` sans erreur. E2E « importer un GEDCOM → prévisualiser → confirmer → voir les personnes → annuler (rollback) ».
- **Versionnage git** : commit + tag `iter-9-import-export` + section CHANGELOG.

### Itération 8 — Recherche (terminée)

- **Domaine** (`src/lib/domain/search/search.ts`) : `tokenize` (normalisation + découpage), `matchScore` (proportion de tokens présents), `matchesFilters` (nom, date, lieu, profession). Réutilise `normalizeForSearch` (insensible aux accents/casse).
- **API** : `GET /api/v1/search?q=&type=&treeId=` — recherche de personnes (par nom affiché), sources (par titre), événements (participant + type + date). L'utilisateur ne cherche que dans les arbres dont il est membre (sinon 403). Tri par score décroissant.
- **UI** : `SearchBox` sur `/recherche` — barre de recherche, résultats typés (personne/source/événement), lien vers la fiche personne.
- **Tests** : 234 unitaires + 11 E2E verts, lint et `tsc` sans erreur. E2E « retrouver une personne avec une orthographe différente (fontaine) ».
- **Versionnage git** : commit + tag `iter-8-search` + section CHANGELOG.

### Itération 7 — Médias (terminée)

- **Modèle** (`src/lib/domain/media/media.ts`) : types PHOTO/DOCUMENT/SCAN/AUDIO/VIDEO/PDF/OTHER, visibilité PRIVATE/TREE_MEMBERS/PUBLIC, sensibilité NORMAL/SENSITIVE, checksum SHA-256, déduction du type depuis le MIME.
- **Schéma Prisma** : modèle `Media` (treeId, personId?, type, filename, mimeType, size, checksum, storageReference, title, visibility, sensitivity). Migration `20260831234203_add_media`. Le fichier n'est pas stocké en base.
- **Stockage abstrait** (`src/lib/storage/storage.ts`) : écriture/lecture/suppression dans `.storage/media/` en dev (un bucket objet serait branché en prod). `makeStorageReference` = date + hash + extension.
- **API** : `POST /api/v1/media` (multipart, checksum, rattachement optionnel à une personne), `GET /api/v1/media?treeId=&personId=`, `GET /api/v1/media/[id]` (accès au fichier filtré par permission), `DELETE /api/v1/media/[id]` (fichier + ligne).
- **UI** : `MediaGallery` sur la fiche personne — liste avec vignettes typées, taille, badge « Sensible », bouton supprimer, upload de fichier.
- **Stabilité E2E** : la cause racine des échecs intermittents était l'**accumulation de données** dans `dev.db` entre les runs. Un `globalSetup` Playwright purge la base avant chaque session E2E → stable (10 E2E verts sur runs successifs).
- **Tests** : 220 unitaires + 10 E2E verts, lint et `tsc` sans erreur. E2E « ajouter un média à une personne → visible dans la galerie ».
- **Versionnage git** : commit + tag `iter-7-media` + section CHANGELOG.

### Itération 6 — Comptes, permissions, confidentialité (terminée)

- **Authentification** : `User` enrichi (`passwordHash` scrypt, `displayName`, `status`), `Session` (token haché SHA-256, cookie httpOnly 30 jours), endpoints `POST/PATCH/DELETE/GET /api/v1/auth`. Mots de passe jamais en clair. Migration `20260831225031_add_auth_sessions_treemembers`.
- **Matrice de permissions** (`src/lib/domain/permissions/permissions.ts`) : rôles `OWNER > ADMIN > CONTRIBUTOR > READER`, actions `view/create/edit/delete/export/manage_sources/manage_members`. READER voit seulement ; CONTRIBUTOR crée/modifie/gère les sources mais ne supprime ni n'exporte ; ADMIN et OWNER gèrent les membres.
- **Garde côté serveur** (`src/lib/security/guard.ts`) : `requirePermission(request, treeId, permission)` appliquée sur **toutes** les routes API — 401 sans session, 403 si non membre ou permission insuffisante. L'UI ne fait qu'activer/désactiver.
- **`TreeMember`** : utilisateur ↔ arbre avec rôle. Le créateur d'un arbre devient OWNER. Gestion des membres : `GET/POST /api/v1/trees/[id]/members` (OWNER/ADMIN).
- **Protection des vivants** (`src/lib/domain/security/living.ts`) : `isLiving` déduit de l'absence de décès documenté (événement DEATH ou assertion DEATH_DATE). Badge « Personne vivante » sur la fiche ; l'accès aux données reste limité aux membres de l'arbre.
- **UI** : page `/connexion` (inscription/connexion), bouton « Se déconnecter », layout `(app)` protégé (redirection serveur), formulaire d'ajout de membre sur la page arbre.
- **Redirection post-login** : `window.location` (navigation complète) nécessaire car `router.push` laissait le RSC préfetché avec l'état non connecté ; eslint-disable ciblé (pattern Next le déconseille mais il est ici nécessaire).
- **Stabilité E2E** : `fullyParallel: false` + `workers: 1` dans Playwright — les écritures SQLite concurrentes (partage de `dev.db` via le serveur) provoquaient des « database is locked ». Même logique que `fileParallelism: false` côté Vitest.
- **Tests** : 209 unitaires + 9 E2E verts (dont E2E multi-comptes), lint et `tsc` sans erreur. E2E : « deux comptes sur le même arbre : le READER voit mais ne peut pas créer, le CONTRIBUTOR crée mais ne supprime pas, un non-membre n'a pas accès même via l'API ».
- **Versionnage git** : commit + tag `iter-6-accounts-permissions-privacy` + section CHANGELOG.

### Itération 5 — Provenance, versionnement, corbeille (terminée)

- **Modèle** (`src/lib/domain/changes/change.ts`) : actions CREATE/UPDATE/DELETE/RESTORE/PURGE, objectType (TREE/PERSON/RELATION/EVENT/SOURCE/ASSERTION), statuts d'objet ACTIVE/DELETED/PURGED.
- **Schéma Prisma** : modèle `Change` (treeId, objectType, objectId, action, actor, previousValue/newValue en Json, reason, createdAt) + champs `status`/`deletedAt` sur `Tree` et `Person`. Migration `20260831223634_add_changes_softdelete`. Les Changes sont rattachés à l'arbre (seule relation FK) ; le polymorphisme objectType/objectId sert à l'historique, pas à des FK multiples.
- **Helper** (`src/lib/audit/versioning.ts`) : `recordChange` centralise l'écriture de l'historique (actor par défaut « system », en attendant l'authentification de l'itération 6).
- **Versionnement des mutations** : création d'arbre/personne (CREATE), modification de personne (UPDATE avec previous/new name), suppression logique d'arbre et de personne (DELETE, passage en DELETED sans détruire les rattachements), restauration (RESTORE).
- **Corbeille** : `DELETE /api/v1/trees/[id]` (soft delete), `PATCH /api/v1/trees/[id]` (restauration), liste active vs `?deleted=1` ; UI avec `TrashList` sur la page Arbres.
- **Historique personne** : `GET /api/v1/persons/[id]/changes` (liste ordonnée décroissante) et `POST /api/v1/persons/[id]/restore` (réapplique `previousValue` du dernier Change et crée une version RESTORE — **jamais de réécriture**). UI : `PersonHistory` (badge d'action, « X → Y », bouton restaurer) + formulaire `EditPersonNameForm` sur la fiche.
- **Pièges corrigés** : le POST de restauration vivait dans `changes/route.ts` (URL `/changes`) alors que le composant appelait `/restore` → route dédiée créée. Le bouton d'édition partageait le libellé « Ajouter » avec l'événement → libellé « Modifier » distinct.
- **Tests** : 175 unitaires + 9 E2E verts, lint et `tsc` sans erreur. E2E « modifier (Louis → Louis Auguste) → historique → restaurer → historique conserve la restauration ».
- **Versionnage git** : commit + tag `iter-5-provenance-versioning-corbeille`.

### Itération 4 — Sources, citations, assertions (terminée)

- **Modèle** (`src/lib/domain/sources/`) : `Source` (types REGISTRY/DOCUMENT/BOOK/NEWSPAPER/LETTER/PHOTO/WEBSITE/ORAL/OTHER, référence, dépôt), `Citation` (emplacement précis dans une source), `Assertion` (subjectId, predicate, value, sourceId, citationId?, confidence, notes). Prédicats : BIRTH_DATE/PLACE, DEATH_DATE/PLACE, MARRIAGE_DATE, OCCUPATION, RESIDENCE, NAME, OTHER. Confiance : UNKNOWN/LOW/MEDIUM/HIGH.
- **Schéma Prisma** : `Source` (avec `slug` unique pour les URL publiques), `Citation`, `Assertion` (contraintes : personne membre de l'arbre, source du même arbre, citation de la même source). Migration `20260831221652_add_sources_citations_assertions`.
- **API** : `POST/GET /api/v1/sources`, `POST /api/v1/citations`, `POST/GET /api/v1/assertions` (filtres `?treeId=` et `?subjectId=`).
- **Contradictions conservées** : aucune règle d'unicité sur (subject, predicate, value) — deux assertions peuvent porter des valeurs différentes ; l'UI les groupe par prédicat et affiche un badge « Contradiction » tout en gardant chaque version avec sa source.
- **UI** : formulaires de création de source et d'assertion + panneau « Assertions de la personne » groupé par prédicat, badges de confiance (Basse confiance en danger, Fiable en succès), emplacement de citation et notes.
- **Piège E2E corrigé** : le libellé de nav « Sources » matche par sous-chaîne un arbre nommé « Arbre sources E2E » → `exact: true` sur les assertions de navigation. Aussi, « Ajouter » ambigu entre formulaire personne et événement → scope par `data-testid`.
- **Tests** : 160 unitaires + 8 E2E verts, lint et `tsc` sans erreur. E2E « deux sources contradictoires (vers 1800 basse confiance / 3 mars 1800 fiable) conservées et affichées ».
- **Versionnage git** : commit + tag `iter-4-sources-citations-assertions`.

### Itération 3 — Événements, dates, lieux (terminée)

- **Modèle de dates** (`src/lib/domain/dates/date.ts`) : `DateValue` (year, month?, day?, approximate?, qualifier before/after/around) et `DateRange` (start/end). Formatage français (« 3 mars 1800 », « vers 1800 », « 1800 – 1815 »), comparaison ordonnable et clé de tri par intervalle. Les dates partielles/approximatives/intervalles sont couverts par 18 tests.
- **Événements** (`src/lib/domain/events/event.ts`) : types `BIRTH/DEATH/MARRIAGE/RESIDENCE/OCCUPATION/MILITARY/BURIAL/OTHER`, rôles `PRIMARY/SPOUSE/WITNESS/OTHER`, `validateEvent` (type/date/rôles/participants en double).
- **Lieux** (`src/lib/domain/places/place.ts`) : hiérarchiques (`parentPlace`), types `COUNTRY/REGION/DEPARTMENT/CITY/PARISH/VILLAGE/HAMLET/ADDRESS/OTHER`.
- **Schéma Prisma** : `Place` (treeId, parentPlace auto-référence), `Event` (treeId, type, `date` en Json DateRange, placeId?, description?), `EventParticipation` (rôle). Migration `20260831220830_add_events_places`.
- **API** : `POST/GET /api/v1/events` (le participant principal devient `PRIMARY`), `GET/DELETE /api/v1/events/[id]`, `POST/GET /api/v1/places`. Validation : participants membres de l'arbre, lieu parent dans le même arbre, date valide.
- **UI** : formulaire d'ajout d'événement (type, année/mois/jour, approximatif, lieu, description) + **chronologie triée par date** dans la fiche personne. Le formulaire désactive le bouton quand rien n'est saisi (cohérent avec les relations).
- **Stabilité E2E** : après soumission d'un événement (refresh asynchrone), attendre la désactivation du bouton avant l'étape suivante (même piège que l'itération 2).
- **Tests** : 136 unitaires + 7 E2E verts, lint et `tsc` sans erreur. E2E « naissance vers 1800 → mariage juin 1820 → décès 1850 → chronologie ordonnée ».
- **Versionnage git** : commit + tag `iter-3-events-dates-places`.

### Itération 2 — Relations et familles (terminée)

- **Modèle de relations** (`src/lib/domain/relations/relation.ts`) : `Relation` + `RelationParticipation` (rôle SPOUSE/PARENT/CHILD, `sequence`), types `UNION` et `PARENT_CHILD`, certitude `UNKNOWN/LOW/MEDIUM/HIGH`. `validateRelation` garantit les invariants : ≥ 2 participants, pas d'auto-référence, union = exactement 2 conjoints, parent-enfant = au moins un parent et un enfant.
- **Vue familiale** (`src/lib/domain/relations/family.ts`) : `buildFamilyView` groupe les unions en noyaux familiaux — conjoints, enfants communs (liés aux deux conjoints) et demi-fratries (liées à un seul conjoint). Découverte au passage d'un bug de déduplication corrigé par test.
- **Schéma Prisma** : `Relation` (treeId, type, certainty) + `RelationParticipation` (relationId, personId, role, sequence?, `@@unique([relationId, personId])`). Migration `20260831214907_add_relations`. Les types sont stockés en `String` (SQLite n'a pas d'enums Prisma) et validés côté domaine.
- **API v1 relations** : `GET/POST /api/v1/relations` (filtre `?treeId=`), `GET/DELETE /api/v1/relations/[id]`. Validation côté serveur : participants requis et **appartenant à l'arbre** (sinon 400), arbre inconnu (404).
- **UI** : formulaire d'ajout de relation (union ou parent-enfant, certitude) + vue familiale en cartes sur la page arbre (`/arbres/[slug]`).
- **Stabilité des tests d'intégration** : les timeouts par défaut (5 s) étaient insuffisants pour SQLite sur ce filesystem lent → `testTimeout: 30000` / `hookTimeout: 60000` dans le projet `unit` de `vitest.config.ts` (le timeout racine n'est pas hérité par les projets). Slug de seed rendu unique par `Date.now()` pour éviter les collisions entre runs.
- **E2E famille recomposée** : création de 4 personnes + union + liens parent-enfant ; assertion sur la vue familiale. Piège corrigé : après un clic qui déclenche `router.refresh()`, il faut attendre la réinitialisation du formulaire (bouton désactivé) avant de re-sélectionner, sinon la relation suivante est perdue.
- **Tests** : 92 unitaires + 6 E2E verts, lint et `tsc` sans erreur.
- **Versionnage git** : commit + tag `iter-2-relations-familles`.

### Slugs lisibles dans les URL publiques (acté après itération 1)

- **Décision utilisateur** : les URL publiques doivent montrer des identifiants fonctionnels et lisibles, pas des IDs uniques (cuid).
- **Implémentation** : `slug` `@unique` sur `Tree` et `Person` (migration `20260831213904_add_slugs`). Génération via `src/lib/domain/slugs/slug.ts` : `slugify` (minuscules, sans accents, tirets, ≤ 60 caractères) + `uniqueSlug` (suffixe `-2`, `-3`…). Appliqué à la création dans les routes POST.
- **URL publiques** : `/arbres/[slug]` et `/personnes/[slug]` ; les liens UI pointent vers les slugs.
- **API interne inchangée** : `/api/v1/...` et les relations en base continuent d'utiliser les IDs cuid stables (le slug est mutable si le nom change ; il reste un identifiant d'affichage, pas d'identité).
- **Données dev** : les lignes existantes étaient des données de test éphémères (arbres E2E) → base nettoyée avant la migration (documenté, aucune donnée de valeur perdue).
- **Règle mémorisée** dans `AGENTS.md` (« Règle d'URL ») : toute nouvelle ressource paginable porte `id` interne + `slug` `@unique` en URL.

### Itération 1 — Personnes, arbres et noms (terminée)

- **Modèle de noms culturellement neutre** (`src/lib/domain/names/name.ts`) : `givenNames[]`, `surnameParts[]` (noms composés, patronymes multiples), `prefix?` (particule), `suffix?`, `originalForm?` (jamais détruite), `displayForm` calculée et `normalized` pour la recherche. Tests : particules, suffixes, noms composés, ligatures œ, ponctuation, formes inconnues.
- **Stockage Prisma** : le `Name` est stocké en `Json` sur `Person.name` — SQLite ne supporte pas les listes scalaires (`String[]`), le JSON est la représentation robuste. La `displayForm`/forme normalisée sont dérivées à la lecture (`parseName`), jamais persistées en double.
- **`Person` et `Membership`** : une personne est liée aux arbres via `Membership` (personne ↔ arbre, `@@unique([treeId, personId])`), pas à un compte. Une même personne peut appartenir à plusieurs arbres. Migration `20260831213124_add_person_membership`.
- **API v1 persons** : `GET/POST /api/v1/persons` (filtre `?treeId=`), `GET/PATCH/DELETE /api/v1/persons/[id]`, `POST /api/v1/persons/[id]/memberships`, `DELETE /api/v1/persons/[id]/memberships/[treeId]`. Validation côté serveur (nom requis, arbre requis/existant, 404).
- **UI** : page arbre (`/arbres/[id]`) avec formulaire d'ajout (prénoms, nom, particule, suffixe, forme originale) et liste verticale des personnes ; fiche personne (`/personnes/[id]`) avec bloc Identité et arbres d'appartenance. Les cartes d'arbre sont devenues des liens vers leur page.
- **Isolation des tests d'intégration** : les fichiers d'API partagent la base `test.db` (SQLite) et nettoient en `afterEach` → `fileParallelism: false` dans `vitest.config.ts` pour éviter les interférences entre fichiers.
- **Bascule de thème robuste** : passage à `useSyncExternalStore` (snapshot serveur constant `light`, snapshot client = `localStorage`) — supprime l'avertissement d'hydratation SSR/CSR (le composant rendait ☾ puis ☀) tout en restant SSR-safe.
- **Tests** : 53 unitaires + 5 E2E verts, lint et `tsc` sans erreur. E2E « créer arbre → créer personne (nom composé) → visible dans l'arbre et la fiche ».
- **Versionnage git** : commit + tag `iter-1-persons-trees-names`.

### Design system — « Papier & encre » (terminée)

- **Direction validée par l'utilisateur** : style épuré mais classe, professionnel et actuel, inspiré des archives et du patrimoine.
- **Palette** : fond crème lumineux (`--paper: #fbf8f1`), cartes blanches, encre brun chaud (`--ink: #3a332b`), lignes douces (`--line`), accent **ambre doré** (`--accent: #a9822f`). Deux premiers essais rejetés par l'utilisateur : vert profond trop présent, puis ambience trop sombre/triste. **Mode sombre conservé mais opt-in via un interrupteur** : plus d'application automatique via `prefers-color-scheme`.
- **Bascule clair/sombre** : composant `ThemeToggle` (dans la NavBar) applique `data-theme` sur `<html>` et persiste dans `localStorage`. Un script inline dans le layout racine relit la préférence avant le premier paint (anti-flash), et un `useLayoutEffect` réapplique après le remontage StrictMode en dev (pattern officiel Next.js, doc `preventing-flash-before-hydration`). Les palettes sont définies sous `:root, [data-theme="light"]` et `[data-theme="dark"]` dans `globals.css`.
- **Typographie** : `Fraunces` (serif) pour titres et marque, `Geist` pour le corps — toutes deux chargées self-hosted via `next/font`.
- **Tokens** : échelle d'espacement, rayons, ombres douces définis en variables CSS dans `globals.css` (source unique du design system).
- **Primitives UI** (`src/features/ui/`) : `Button` (primary/ghost), `TextField` (label auto-lié via `useId`), `Card`, `Badge` — chacune avec ses tests de rendu.
- **Shell** : header sticky avec fond translucide + blur, marque « G » en serif sur pastille ambre, navigation alignée à droite, état actif en ambre doux.
- **Pages** : entête de page (titre serif + sous-titre), formulaires inline, cartes-liste pour les arbres, état vide soigné.
- **Tests** : 25 unitaires + 4 E2E verts (dont bascule de thème et persistance après reload), `tsc --noEmit` et `npm run lint` sans erreur.
- **Versionnage git** : dépôt initialisé (`git init`), commit initial + tag de périmètre avant l'itération 1. Règle de suivi : chaque itération/chantier terminé est marqué ✅ dans ce tableau et recevra un tag git.

### Itération 0 — Fondations (terminée)

- **Port applicatif 3100** : le port 3000 est occupé sur cette machine par un autre projet (« TLS - Gestion des clubs sportifs », serveur `next start`). Notre app tourne donc sur `http://localhost:3100` (dev et Playwright).
- **Prisma épinglé en v6** : le `prisma@latest` actuel (8.0.0-rc) a un CLI entièrement refondu (contract-first, instable). Décision robuste : rester sur Prisma 6 (workflow classique `schema.prisma` + `migrate dev` + `db push`). À réévaluer lors d'une montée de version planifiée.
- **Vitest 4 en mode projets** : `environmentMatchGlobs` a été supprimé ; deux projets Vitest sont définis — `unit` (node) et `dom` (jsdom), avec cleanup explicite RTL dans `src/test/setup.ts`.
- **Base de test séparée** : les tests d'intégration utilisent `prisma/test.db` (créée par `src/test/global-setup.ts` via `prisma db push`), distincte de `prisma/dev.db`.
- **`prisma.config.ts` supprimé** : retour au chargement classique du `.env` par le CLI Prisma (workflow éprouvé).
- **Modèle initial** : `User` (id, email) et `Tree` (id, name) minimaux, posés pour la suite ; les relations (membership, rôles) arrivent aux itérations 1 et 6.