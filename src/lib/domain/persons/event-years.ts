// Extraction des années de naissance/décès à partir des participations à des
// événements d'une personne (BIRTH/DEATH). Factorisé pour être partagé entre
// la page arbre et le chargement borné de l'arbre généalogique (itération 15).

import { isDateRange } from "@/lib/domain/dates/date";
import { EVENT_TYPES } from "@/lib/domain/events/event";

export type PersonEventParticipation = {
  event: { type: string; date: unknown };
};

export type PersonEventYears = {
  birthYear?: number;
  deathYear?: number;
};

function yearOfEvent(
  participations: PersonEventParticipation[],
  type: string,
): number | undefined {
  const date = participations.find((p) => p.event.type === type)?.event.date;
  if (!date || !isDateRange(date)) return undefined;
  return date.start?.year;
}

/** Dérive les années de naissance et de décès depuis les événements de la personne. */
export function extractEventYears(
  participations: PersonEventParticipation[],
): PersonEventYears {
  return {
    birthYear: yearOfEvent(participations, EVENT_TYPES.BIRTH),
    deathYear: yearOfEvent(participations, EVENT_TYPES.DEATH),
  };
}
