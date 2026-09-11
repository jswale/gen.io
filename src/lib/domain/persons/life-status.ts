// Statut de vie saisi dans le formulaire « Nouvel arbre ». Il pilote
// l'affichage des champs de décès et l'envoi des données de décès. Il n'est
// pas stocké sur Person : côté lecture, le statut est dérivé de la présence
// d'un événement DEATH (voir src/lib/domain/security/living.ts).

export const LIFE_STATUSES = {
  LIVING: "LIVING",
  DECEASED: "DECEASED",
  UNKNOWN: "UNKNOWN",
} as const;

export type LifeStatus = (typeof LIFE_STATUSES)[keyof typeof LIFE_STATUSES];

export function isLifeStatus(value: unknown): value is LifeStatus {
  return Object.values(LIFE_STATUSES).includes(value as LifeStatus);
}