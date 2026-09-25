# Règles de travail pour l'agent

## Règle de test

- Le code doit être testé **au maximum** : chaque itération livrée doit s'accompagner de ses tests (unitaires, intégration, E2E selon la couche modifiée).
- Toute nouvelle fonctionnalité ou correction de bug doit être couverte par un test qui échoue avant le correctif et passe après.
- Les commandes de test sont documentées dans `roadmap.md` ; elles doivent passer avant de déclarer une itération terminée.
- Les tests de rendu (Playwright / Testing Library) sont obligatoires pour toute évolution d'interface.
- Ne jamais livrer de code sans avoir vérifié qu'il ne casse pas les tests existants (`npm test`).

## Contexte projet

- Projet : application généalogique V1 (spécification dans `plan.md`, plan de dev dans `roadmap.md`).
- Stack : Next.js + TypeScript fullstack, Prisma, SQLite (dev) / Postgres (prod).
- Tests : Vitest + Testing Library + Playwright.
- Approche : vertical slices itératives — à chaque itération, un noyau domaine + API + UI testable.
- Interface en français, architecture i18n dès le départ.

## Règle de décision

- Ne solliciter l'utilisateur que pour les vrais arbitrages. Pour le reste, prendre la décision la plus robuste, la documenter dans `roadmap.md` et continuer.

## Règle d'URL (identifiants)

- **Tous les chemins/routes publics sont en anglais** (`/trees`, `/people`, `/search`, `/account`, `/activity`, `/settings`, `/sources`, `/login`) : jamais de segments français (`/arbres`, `/personnes`, `/recherche`, `/connexion`…). Les libellés visibles restent traduits, mais l'URL reste en anglais.
- **Les URL publiques utilisent des slugs lisibles et fonctionnels**, jamais d'identifiants uniques (cuid) :
  - `/trees/[slug]` (ex. `/trees/famille-martin`) et `/people/[slug]` (ex. `/people/marie-jeanne-de-la-fontaine`).
  - Un slug = `slugify(nom)` (minuscules, sans accents, tirets, ≤ 60 caractères) rendu **unique** par suffixe `-2`, `-3`… (`uniqueSlug` dans `src/lib/domain/slugs/slug.ts`).
- **Les IDs internes (cuid) restent utilisés par l'API** (`/api/v1/...`) et les relations en base ; le slug ne sert qu'à l'affichage dans les URL publiques. Les routes API sont déjà en anglais.
- Toute nouvelle ressource paginable doit respecter ce couple `id` (interne) + `slug` (URL), avec `slug` en colonne `@unique` côté Prisma — et un chemin de route en anglais.
- À chaque itération/chantier terminé : marquer `✅` dans le tableau de suivi de `roadmap.md` (§8), documenter dans le journal (§9), poser un tag git `iter-N-nom` avant d'enchaîner. Le `CHANGELOG.md` suit les règles de `CLAUDE.md` : section « Non publié » enrichie après chaque commit ; à chaque bump, entrée de version concise et non technique reliée au tag, et `version` de `package.json` mise à jour.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
