# Changelog — Généalogie V1

Toutes les évolutions notables de l'application sont documentées ici, par version.
Le format s'inspire de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).
Chaque version correspond à une itération du `roadmap.md` et à un tag git (`iter-N-nom`).

## [1.1.0] — 2026-09-01 · Import des exemples GEDCOM

### Ajouté

- **`npm run sample`** : importe tous les fichiers `.ged` du dossier `sample/` en base (un compte + un arbre par fichier), avec personnes, unions, relations parent-enfant et événements naissance/décès.
- **Robustesse** : `createMany` groupés dans une transaction par fichier (évite les verrous SQLite et la lenteur des inserts imbriqués), slugs uniques via préfixe de fichier + xref, entrées sans nom ignorées et comptées.

### Notes

- Les 5 fichiers `sample/*.ged` importent **4515 personnes, 7151 relations, 6754 événements** répartis dans 5 arbres (dont `SwalesZhaoFamilyTree` avec 3301 personnes).

## [1.0.0] — 2026-09-01 · itération 13 : Critères d'acceptation & revue finale (`iter-13-acceptance-final`)

### Ajouté

- **Critères d'acceptation** : jeu transversal dans `acceptance.md` couvrant le modèle métier, les permissions, le versionnement, l'import/export, l'UX, la sécurité/confidentialité et la performance.
- **Checklist V1** : parcourue dans `plan.md` §23 (implémenté vs réservé V2).

### Tests

- 273 unitaires + 13 E2E verts (2 runs successifs), lint et `tsc` sans erreur — aucun test rouge.

## [0.13.0] — 2026-09-01 · itération 12 : Durcissement RGPD & sauvegardes (`iter-12-rgpd-backups`)

### Ajouté

- **Portabilité** : `GET /api/v1/rgpd/portability` exporte les données de l'utilisateur en JSON.
- **Suppression de compte** : `DELETE /api/v1/rgpd` — le compte, sessions, commentaires, activités, notifications et rôles sont supprimés ; les **arbres partagés restent**, les arbres orphelins sont purgés.
- **UI** : page `/parametres` avec panneau RGPD (export, suppression en deux temps).

### Tests

- 273 unitaires + 13 E2E verts.

## [0.12.0] — 2026-09-01 · itération 11 : Grands arbres & performance (`iter-11-large-trees-performance`)

### Ajouté

- **Pagination par curseur** : `parsePageParams`/`paginate` (stable sous ajouts), `GET /api/v1/trees/[id]/persons?cursor=&take=`.
- **UI** : liste paginée avec chargement progressif (palier de 50), bouton « Charger plus », compteur de personnes.

### Tests

- 265 unitaires + 13 E2E verts.

## [0.11.0] — 2026-09-01 · itération 10 : Collaboration & notifications (`iter-10-collaboration-notifications`)

### Ajouté

- **Commentaires** : `Comment` attaché à un objet sans modifier les faits, API `POST/GET /api/v1/comments`, section de commentaires sur la fiche personne.
- **Notifications** : types (invitation, mention, commentaire, collaboration, import, etc.), API liste + marquer comme lue.
- **Activité** : flux d'activité par arbre (acteur, type, objet), page `/activite`.
- **UI** : commentaires sur les fiches, notifications et activité sur la page Activité.

### Tests

- 255 unitaires + 13 E2E verts.

## [0.10.0] — 2026-09-01 · itération 9 : Import / export (`iter-9-import-export`)

### Ajouté

- **Parsing GEDCOM 5.5** minimal (personnes, noms, dates, familles, liens) et export JSON / CSV / GEDCOM (avec rapport de pertes).
- **API** : `POST /api/v1/import` (détection de format, prévisualisation, doublons **proposés jamais fusionnés**, confirmation), `POST /api/v1/import/[id]/rollback`, `GET /api/v1/export` (filtré par permission EXPORT).
- **Modèle `Import`** : traçage des imports (source, version, mapping, statut, ids créés) pour l'annulation.
- **UI** : panneau import/export sur la page arbre (prévisualisation, confirmation, annulation, export).

### Tests

- 247 unitaires + 12 E2E verts.

## [0.9.0] — 2026-09-01 · itération 8 : Recherche (`iter-8-search`)

### Ajouté

- **Recherche normalisée** : `matchScore`/`tokenize` insensibles aux accents et à la casse, réutilisant la normalisation des noms.
- **API** : `GET /api/v1/search` — personnes (par nom), sources (par titre), événements (participant + type + date), filtres `type` et `treeId`. La recherche est limitée aux arbres dont on est membre (403 sinon), résultats triés par pertinence.
- **UI** : page `/recherche` avec barre de recherche et résultats typés, lien vers la fiche personne.

### Tests

- 234 unitaires + 11 E2E verts.

## [0.8.0] — 2026-09-01 · itération 7 : Médias (`iter-7-media`)

### Ajouté

- **Médias** : types (photo, document, scan, audio, vidéo, PDF, autre), visibilité `PRIVATE/TREE_MEMBERS/PUBLIC`, sensibilité `NORMAL/SENSITIVE`, checksum SHA-256.
- **Stockage abstrait** : fichiers hors base dans `.storage/media/` (bucket objet prévu en prod), `storageReference` unique.
- **API** : upload multipart (`POST /api/v1/media`), liste filtrée, accès au fichier filtré par permission, suppression.
- **UI** : galerie média sur la fiche personne (vignettes typées, taille, badge « Sensible », upload, suppression).

### Corrigé

- **Stabilité E2E** : la cause racine des échecs intermittents était l'accumulation de données dans `dev.db` entre les runs → `globalSetup` Playwright purge la base avant chaque session.

### Tests

- 220 unitaires + 10 E2E verts.

## [0.7.0] — 2026-09-01 · itération 6 : Comptes, permissions, confidentialité (`iter-6-accounts-permissions-privacy`)

### Ajouté

- **Authentification** : inscription, connexion, déconnexion et session courante (`POST/PATCH/DELETE/GET /api/v1/auth`). Mots de passe hachés (scrypt, `node:crypto`), sessions en base (token haché SHA-256), cookie `httpOnly` 30 jours.
- **Matrice de permissions** (`src/lib/domain/permissions/permissions.ts`) : rôles `OWNER > ADMIN > CONTRIBUTOR > READER`, actions `view/create/edit/delete/export/manage_sources/manage_members`, appliquée **côté serveur**.
- **Modèle de données** : `User` enrichi (`passwordHash`, `displayName`, `status`), `Session`, `TreeMember` (utilisateur ↔ arbre avec rôle). Migration `add_auth_sessions_treemembers`.
- **Garde de permission** sur toutes les routes API : 401 sans session, 403 si non membre ou permission insuffisante. Le créateur d'un arbre devient OWNER.
- **Gestion des membres** : `GET/POST /api/v1/trees/[id]/members` (OWNER/ADMIN), formulaire d'invitation par e-mail.
- **Protection des personnes vivantes** : badge « Personne vivante » sur la fiche (`isLiving` déduit de l'absence de décès documenté) ; accès aux données limité aux membres de l'arbre.
- **UI** : page `/connexion` (inscription/connexion), bouton « Se déconnecter », layout `(app)` protégé, formulaire d'ajout de membre sur la page arbre.

### Corrigé

- **Redirection post-connexion** : navigation complète (`window.location`) après pose du cookie, pour que le layout serveur relise la session (le RSC préfetché gardait l'état non connecté).
- **Stabilité E2E** : `fullyParallel: false` + `workers: 1` — les écritures SQLite concurrentes provoquaient des « database is locked » (même cause que Vitest).

### Tests

- 209 unitaires + 9 E2E verts (dont multi-comptes : READER voit sans créer, CONTRIBUTOR crée sans supprimer, non-membre refusé côté serveur).

## [0.6.0] — 2026-08-31 · itération 5 : Provenance, versionnement, corbeille (`iter-5-provenance-versioning-corbeille`)

### Ajouté

- **Versionnement** : modèle `Change` (action `CREATE/UPDATE/DELETE/RESTORE/PURGE`, objet cible, valeurs précédente/nouvelle, auteur, date), enregistré à chaque mutation via `recordChange`.
- **Suppression logique** : statuts `ACTIVE/DELETED/PURGED` sur `Tree` et `Person` ; corbeille d'arbres (liste active vs `?deleted=1`), restauration d'un arbre.
- **Historique personne** : `GET /api/v1/persons/[id]/changes` et `POST /api/v1/persons/[id]/restore` (restauration = nouvelle version RESTORE, jamais de réécriture).
- **UI** : formulaire de modification du nom sur la fiche, chronologie de l'historique avec bouton « Restaurer cette version », corbeille sur la page Arbres.

### Corrigé

- Route de restauration déplacée de `/changes` vers `/restore` (l'UI l'appelait sous la mauvaise URL).
- Bouton d'édition du nom renommé « Modifier » (ambigu avec « Ajouter » des événements).

### Tests

- 175 unitaires + 9 E2E verts.

## [0.5.0] — 2026-08-31 · itération 4 : Sources, citations, assertions (`iter-4-sources-citations-assertions`)

### Ajouté

- **Modèle** : `Source` (types registre/document/livre/presse/lettre/photo/site/témoignage, référence, dépôt), `Citation` (emplacement précis), `Assertion` (sujet, prédicat, valeur, confiance `UNKNOWN/LOW/MEDIUM/HIGH`, notes).
- **Contradictions conservées** : deux sources peuvent affirmer des valeurs différentes ; l'UI les groupe par prédicat avec un badge « Contradiction ».
- **API** : CRUD sources, citations, assertions (personne, source et citation vérifiées dans le même arbre).
- **UI** : formulaires source + assertion, panneau « Assertions de la personne » avec badges de confiance ; liste des sources sur la page d'un arbre.

### Tests

- 160 unitaires + 8 E2E verts.

## [0.4.0] — 2026-08-31 · itération 3 : Événements, dates, lieux (`iter-3-events-dates-places`)

### Ajouté

- **Dates** : `DateValue`/`DateRange` (partielles, approximatives « vers/avant/après », intervalles), formatage français, tri chronologique.
- **Événements** : 8 types (naissance, décès, mariage, résidence, profession, militaire, sépulture, autre), rôles de participation, validation.
- **Lieux** : hiérarchiques (pays → région → ville…), types standardisés.
- **API** : CRUD événements et lieux.
- **UI** : formulaire de saisie (année/mois/jour, approximatif, lieu, description) + chronologie triée dans la fiche personne.

### Tests

- 136 unitaires + 7 E2E verts.

## [0.3.0] — 2026-08-31 · itération 2 : Relations et familles (`iter-2-relations-familles`)

### Ajouté

- **Relations** : types `UNION` et `PARENT_CHILD`, participations avec rôle et séquence, certitude, validation (pas d'auto-référence, participants requis).
- **Vue familiale** : conjoints, enfants communs, demi-fratries (familles recomposées).
- **API** : CRUD relations, participants vérifiés membres de l'arbre.
- **UI** : formulaire d'ajout de relation + vue familiale en cartes.

### Tests

- 92 unitaires + 6 E2E verts.

## [0.2.0] — 2026-08-31 · itération 1 : Personnes, arbres et noms (`iter-1-persons-trees-names`)

### Ajouté

- **Modèle de noms** culturellement neutre (prénoms, parties de nom, particule, suffixe, forme originale conservée).
- **Personnes** liées aux arbres via `Membership` (une personne peut appartenir à plusieurs arbres).
- **API** : CRUD personnes + ajout/retrait à un arbre.
- **UI** : page arbre (formulaire + liste verticale), fiche personne (Identité).

### Corrigé

- **URL fonctionnelles** (`iter-1-slugs`) : slugs lisibles (`/arbres/famille-martin`, `/personnes/marie-martin`) remplaçant les IDs uniques dans les URL publiques ; les IDs restent internes à l'API.

### Tests

- 62 unitaires + 5 E2E verts.

## [0.1.0] — 2026-08-31 · itération 0 : Fondations + Design system (`iter-0-design-system`)

### Ajouté

- **Fondations** : shell Next.js App Router (port 3100), CRUD arbre minimal, i18n fr, pipeline de test (Vitest + Testing Library + Playwright).
- **Design system « Papier & encre »** : palette crème/ambre, typographies Fraunces + Geist, mode clair/sombre opt-in, primitives UI (`Button`, `TextField`, `Card`, `Badge`), header sticky.

### Tests

- 25 unitaires + 4 E2E verts.

---

## Prochaines versions

- [ ] V2 — Lieux historiques (coordonnées, historique de noms), fusion de personnes, ZIP, invitations par e-mail, dérivés médias, métadonnées EXIF, conflits concurrents, accessibilité avancée, cartographie