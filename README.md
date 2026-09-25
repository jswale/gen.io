# gen.io — Généalogie V1

Application généalogique construite par itérations verticales. Spécification métier dans `plan.md`, plan de développement et décisions dans `roadmap.md`, évolution par version dans `CHANGELOG.md`, critères d'acceptation dans `acceptance.md`.

## État (V1 terminée)

Les 13 itérations du `roadmap.md` sont livrées : fondations, design system, personnes/arbres/noms, relations, événements/dates/lieux, sources/citations/assertions, versionnement, comptes/permissions/confidentialité, médias, recherche, import/export, collaboration/notifications, performance, RGPD. Voir la checklist V1 (§23 du `plan.md`) et `acceptance.md` pour le détail implémenté vs réservé V2.

## Stack

Next.js 16 (App Router) + TypeScript, Prisma 6 (SQLite en dev / Postgres en prod), Vitest + Testing Library, Playwright.

## Commandes

```bash
npm run dev        # serveur de dev sur http://localhost:3100
npm run lint       # ESLint
npm test           # Vitest : unitaires + intégration + composants
npm run test:e2e   # Playwright : E2E + rendu (port 3100)
npx prisma migrate dev  # migrations après évolution du schéma
```

## Lancer en local avec Docker

```bash
docker compose up --build
```

L'application est disponible sur http://localhost:3100. Les migrations Prisma sont appliquées au démarrage ; la base SQLite et les médias sont conservés dans le volume Docker `gen-data`. Pour repartir de zéro : `docker compose down -v`. Pour charger l'arbre d'exemple : `docker compose exec app npm run seed`.

## Règles de travail

- Le code doit être testé au maximum : chaque itération livrée s'accompagne de ses tests.
- Une itération est terminée quand ses tests passent, `npm run lint` est vert, le rendu est vérifiable dans le navigateur et le schéma Prisma est à jour.
- Les décisions sont documentées dans `roadmap.md` (tableau de suivi §8 et journal §9).
- Chaque itération/chantier terminé reçoit un tag git (`iter-N-nom`).