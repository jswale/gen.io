// Modèle des arbres (voir plan.md). La visibilité d'un arbre détermine qui
// peut le consulter via la recherche : PRIVATE (membres uniquement) ou
// PUBLIC (ouvert à toute personne authentifiée).

export const TREE_VISIBILITY = {
  PRIVATE: "PRIVATE",
  PUBLIC: "PUBLIC",
} as const;

export type TreeVisibility =
  (typeof TREE_VISIBILITY)[keyof typeof TREE_VISIBILITY];

export function isTreeVisibility(value: unknown): value is TreeVisibility {
  return Object.values(TREE_VISIBILITY).includes(value as TreeVisibility);
}