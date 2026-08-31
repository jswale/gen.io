// Recherche normalisée (voir plan.md §13). La normalisation des noms existe
// déjà dans src/lib/domain/names ; ici on définit la correspondance de tokens
// et les filtres combinables, indépendamment de la base.

import { normalizeForSearch } from "@/lib/domain/names/name";

export type SearchFilters = {
  query: string;
  treeId?: string;
  name?: string;
  date?: string;
  place?: string;
  occupation?: string;
};

/** Décompose une requête en tokens normalisés. */
export function tokenize(value: string): string[] {
  const normalized = normalizeForSearch(value);
  return normalized ? normalized.split(/\s+/) : [];
}

/**
 * Score de correspondance entre une requête et une chaîne normalisée.
 * 1 = tous les tokens présents (ordre libre), 0 = aucun.
 */
export function matchScore(query: string, candidate: string): number {
  const tokens = tokenize(query);
  if (tokens.length === 0) return 0;
  const haystack = normalizeForSearch(candidate);
  const hits = tokens.filter((token) => haystack.includes(token)).length;
  return hits / tokens.length;
}

export function matchesFilters(
  filters: SearchFilters,
  record: {
    name?: string;
    date?: string;
    place?: string;
    occupation?: string;
  },
): boolean {
  if (filters.name && !normalizeForSearch(record.name ?? "").includes(normalizeForSearch(filters.name))) {
    return false;
  }
  if (filters.date && !normalizeForSearch(record.date ?? "").includes(normalizeForSearch(filters.date))) {
    return false;
  }
  if (filters.place && !normalizeForSearch(record.place ?? "").includes(normalizeForSearch(filters.place))) {
    return false;
  }
  if (filters.occupation && !normalizeForSearch(record.occupation ?? "").includes(normalizeForSearch(filters.occupation))) {
    return false;
  }
  return true;
}