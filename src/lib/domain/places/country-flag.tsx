// Drapeau d'un pays à partir de son code ISO 3166-1 alpha-2 (ex. « FR »),
// rendu en SVG (`country-flag-icons`) plutôt qu'en emoji : les drapeaux
// emoji ne sont pas rendus par la police système par défaut sous Windows
// (affiche les deux lettres du code au lieu d'un drapeau), alors que le SVG
// s'affiche de façon identique sur toutes les plateformes.

import * as flags from "country-flag-icons/react/3x2";

type FlagComponent = (props: { className?: string; title?: string }) => React.ReactElement;

const flagsByCode = flags as unknown as Record<string, FlagComponent>;

/** `null` si le code est absent/invalide (ex. lieu non géocodé, ou code non
 * reconnu par le jeu d'icônes). */
export function CountryFlag({ countryCode, className }: { countryCode: string | null | undefined; className?: string }) {
  if (!countryCode || !/^[A-Za-z]{2}$/.test(countryCode)) return null;
  const Flag = flagsByCode[countryCode.toUpperCase()];
  if (!Flag) return null;
  return <Flag className={`country-flag ${className ?? ""}`.trim()} title={countryCode.toUpperCase()} />;
}
