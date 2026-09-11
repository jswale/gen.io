// Genre d'une personne (voir plan.md). Stocké en colonne sur Person ;
// le statut de vie (lifeStatus) est saisi dans le formulaire mais jamais
// stocké : il est dérivé côté lecture de la présence d'un événement DEATH.

export const GENDERS = {
  MALE: "MALE",
  FEMALE: "FEMALE",
  NONBINARY: "NONBINARY",
  UNKNOWN: "UNKNOWN",
} as const;

export type Gender = (typeof GENDERS)[keyof typeof GENDERS];

export function isGender(value: unknown): value is Gender {
  return Object.values(GENDERS).includes(value as Gender);
}