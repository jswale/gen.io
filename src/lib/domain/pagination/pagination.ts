// Pagination pour les grands arbres (voir plan.md §14, itération 11).
// Chargement par paliers : curseur (createdAt/id) plutôt que offset
// pour rester stable quand des données sont ajoutées en cours de lecture.

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 500;

export type PageParams = {
  cursor?: string;
  take: number;
};

export type Page<T> = {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
};

export function parsePageParams(searchParams: URLSearchParams): PageParams {
  const cursor = searchParams.get("cursor") ?? undefined;
  const rawTake = parseInt(searchParams.get("take") ?? "", 10);
  const take = Number.isNaN(rawTake)
    ? DEFAULT_PAGE_SIZE
    : Math.min(Math.max(rawTake, 1), MAX_PAGE_SIZE);
  return { cursor, take };
}

/**
 * Construit une page à partir d'une liste ordonnée dont chaque élément a
 * un `cursorKey` (par ex. createdAt). Retourne les items, le prochain
 * curseur (le dernier id) et hasMore.
 */
export function paginate<T extends { cursorKey: string; id: string }>(
  rows: T[],
  take: number,
): Page<T> {
  if (rows.length === 0) return { items: [], nextCursor: null, hasMore: false };
  const items = rows.slice(0, take);
  const hasMore = rows.length > take;
  const nextCursor = hasMore ? items[items.length - 1].cursorKey : null;
  return { items, nextCursor, hasMore };
}