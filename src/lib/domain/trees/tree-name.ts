// Règles du nom et du slug d'un arbre, partagées par l'API et le formulaire
// de la page Administration.

import { slugify } from "@/lib/domain/slugs/slug";

export const TREE_NAME_MAX_LENGTH = 120;

/** Nom nettoyé, ou `null` s'il est vide ou trop long. */
export function normalizeTreeName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  if (!name || name.length > TREE_NAME_MAX_LENGTH) return null;
  return name;
}

/** Slug saisi, mis en forme (minuscules, sans accents, tirets), ou `null`
 * s'il ne contient aucun caractère utilisable. */
export function normalizeTreeSlug(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return slugify(value) || null;
}
