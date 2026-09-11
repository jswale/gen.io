// Fabrication des données d'événements (BIRTH/DEATH) et des lieux associés
// à partir d'un brouillon de personne souche / parent. Utilisé par l'API de
// création d'arbre (racine) et par l'ajout de parents.

import { EVENT_TYPES } from "@/lib/domain/events/event";
import type { DateRange } from "@/lib/domain/dates/date";
import type { PersonDraft } from "./person-draft";

export type DraftFacts = {
  events: {
    type: string;
    date?: DateRange;
    placeId?: string;
  }[];
  /** Lieux à créer (nom → ordre d'affichage). */
  places: { name: string; type: string }[];
};

/**
 * Lieux à créer (nom → ordre d'affichage). Le lieu de décès n'est pris en
 * compte que lorsqu'une date de décès est renseignée.
 */
export function placesFromDraft(draft: PersonDraft): string[] {
  const names: string[] = [];
  for (const name of [
    draft.birthPlace,
    draft.deathDate ? draft.deathPlace : undefined,
  ]) {
    if (name && name.trim() !== "" && !names.includes(name)) {
      names.push(name.trim());
    }
  }
  return names;
}

/**
 * Construit la liste des événements (BIRTH/DEATH) et des lieux associés.
 * Le statut de vie (Vivant/Décédé/Inconnu) est saisi dans le formulaire et
 * pilote l'envoi des données de décès ; un événement DEATH est créé
 * **uniquement** quand une date est renseignée (c'est ce qui fait dériver
 * lifeStatus côté lecture).
 */
export function eventsFromDraft(draft: PersonDraft, placeIds: Record<string, string>): DraftFacts["events"] {
  const events: DraftFacts["events"] = [];

  if (draft.birthDate || draft.birthPlace) {
    events.push({
      type: EVENT_TYPES.BIRTH,
      ...(draft.birthDate ? { date: draft.birthDate } : {}),
      ...(draft.birthPlace && placeIds[draft.birthPlace]
        ? { placeId: placeIds[draft.birthPlace] }
        : {}),
    });
  }

  if (draft.deathDate) {
    events.push({
      type: EVENT_TYPES.DEATH,
      date: draft.deathDate,
      ...(draft.deathPlace && placeIds[draft.deathPlace]
        ? { placeId: placeIds[draft.deathPlace] }
        : {}),
    });
  }

  return events;
}