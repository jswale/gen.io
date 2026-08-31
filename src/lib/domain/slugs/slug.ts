// Génération de slugs lisibles pour les URL publiques.
// Les IDs internes (cuid) restent utilisés par l'API ; le slug sert
// uniquement à l'affichage dans les URL (/arbres/famille-martin).

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "oe")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Cherche le premier slug disponible : `base`, `base-2`, `base-3`… */
export async function uniqueSlug(
  base: string,
  exists: (slug: string) => Promise<boolean>,
): Promise<string> {
  const candidate = base || "element";
  if (!(await exists(candidate))) return candidate;

  for (let i = 2; i < 1000; i += 1) {
    const next = `${candidate}-${i}`;
    if (!(await exists(next))) return next;
  }

  return `${candidate}-${Date.now().toString(36)}`;
}