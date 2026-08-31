// Modèle des événements (voir plan.md §5-6). Un événement a un type,
// une date (DateRange), un lieu optionnel, des participants avec rôle.

import { isDateRange, type DateRange } from "@/lib/domain/dates/date";

export const EVENT_TYPES = {
  BIRTH: "BIRTH",
  DEATH: "DEATH",
  MARRIAGE: "MARRIAGE",
  RESIDENCE: "RESIDENCE",
  OCCUPATION: "OCCUPATION",
  MILITARY: "MILITARY",
  BURIAL: "BURIAL",
  OTHER: "OTHER",
} as const;

export type EventType = (typeof EVENT_TYPES)[keyof typeof EVENT_TYPES];

export const EVENT_ROLES = {
  PRIMARY: "PRIMARY",
  SPOUSE: "SPOUSE",
  WITNESS: "WITNESS",
  OTHER: "OTHER",
} as const;

export type EventRole = (typeof EVENT_ROLES)[keyof typeof EVENT_ROLES];

export type EventInput = {
  type: EventType;
  date?: DateRange;
  placeId?: string;
  description?: string;
  personId: string;
  treeId: string;
  participants?: {
    personId: string;
    role: EventRole;
  }[];
};

export type ValidationResult = { ok: true } | { ok: false; errors: string[] };

export function isEventType(value: unknown): value is EventType {
  return Object.values(EVENT_TYPES).includes(value as EventType);
}

export function isEventRole(value: unknown): value is EventRole {
  return Object.values(EVENT_ROLES).includes(value as EventRole);
}

/** Valide un événement. Retourne la liste des erreurs (vide si valide). */
export function validateEvent(input: EventInput): ValidationResult {
  const errors: string[] = [];

  if (!isEventType(input.type)) {
    errors.push("Type d'événement inconnu.");
  }
  if (input.date !== undefined && !isDateRange(input.date)) {
    errors.push("Date invalide.");
  }
  if (input.participants) {
    const ids = input.participants.map((p) => p.personId);
    if (new Set(ids).size !== ids.length) {
      errors.push("Une personne ne peut pas participer deux fois au même événement.");
    }
    for (const p of input.participants) {
      if (!isEventRole(p.role)) {
        errors.push(`Rôle inconnu : ${p.role}.`);
      }
    }
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true };
}