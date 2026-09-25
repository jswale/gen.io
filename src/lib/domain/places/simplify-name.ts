// Forme condensée d'un nom de lieu pour l'affichage courant : « <ville>,
// <pays> » plutôt que la hiérarchie complète (ville, département, région,
// pays…) — trop verbeuse une fois les lieux normalisés via Nominatim (voir
// `geocode.ts`). Le nom complet reste consultable au survol (`title`).

/** Un nom déjà court (au plus « ville, pays ») est renvoyé tel quel — rien
 * à condenser. Un nom plus long garde son premier segment (le plus
 * précis) et le dernier (le pays, en toute fin de la hiérarchie Nominatim). */
export function simplifyPlaceName(name: string): string {
  const segments = name
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length <= 2) return name;
  return `${segments[0]}, ${segments[segments.length - 1]}`;
}
