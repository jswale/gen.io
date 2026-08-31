// Modèle des lieux (voir plan.md §7) : hiérarchiques (parentPlace),
// avec un type standardisé. Le coordonnées et historique des noms sont
// prévus en V2 (décision roadmap).

export const PLACE_TYPES = {
  COUNTRY: "COUNTRY",
  REGION: "REGION",
  DEPARTMENT: "DEPARTMENT",
  CITY: "CITY",
  PARISH: "PARISH",
  VILLAGE: "VILLAGE",
  HAMLET: "HAMLET",
  ADDRESS: "ADDRESS",
  OTHER: "OTHER",
} as const;

export type PlaceType = (typeof PLACE_TYPES)[keyof typeof PLACE_TYPES];

export type PlaceInput = {
  name: string;
  type: PlaceType;
  parentPlaceId?: string;
};

export function isPlaceType(value: unknown): value is PlaceType {
  return Object.values(PLACE_TYPES).includes(value as PlaceType);
}