# gen.io — Généalogie V1

Application généalogique construite par itérations verticales. Spécification métier dans `plan.md`, plan de développement et décisions dans `roadmap.md`.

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

## Règles de travail

- Le code doit être testé au maximum : chaque itération livrée s'accompagne de ses tests.
- Une itération est terminée quand ses tests passent, `npm run lint` est vert, le rendu est vérifiable dans le navigateur et le schéma Prisma est à jour.
- Les décisions sont documentées dans `roadmap.md` (tableau de suivi §8 et journal §9).
- Chaque itération/chantier terminé reçoit un tag git.