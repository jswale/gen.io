// Brouillon de création d'une personne souche (ou parent) dans le cadre de
// la création d'un arbre. Regroupe le nom, le genre et les faits de
// naissance/décès saisis dans la popup. Les événements BIRTH/DEATH et les
// lieux sont créés par l'API à partir de ces informations.

import { isDateRange, type DateRange } from "@/lib/domain/dates/date";
import { createName } from "@/lib/domain/names/name";
import { type NameRecord } from "@/lib/domain/names/persist";
import { GENDERS, isGender, type Gender } from "./gender";

export type PersonDraftInput = {
  name: unknown;
  gender?: unknown;
  birthDate?: unknown;
  birthPlace?: unknown;
  deathDate?: unknown;
  deathPlace?: unknown;
};

export type PersonDraft = {
  name: NameRecord;
  gender: Gender;
  birthDate?: DateRange;
  birthPlace?: string;
  deathDate?: DateRange;
  deathPlace?: string;
};

export function parsePersonDraft(value: unknown): PersonDraft | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as PersonDraftInput;

  if (typeof record.name !== "object" || record.name === null) return null;
  const name = record.name as NameRecord;
  // Le nom de famille est facultatif (toutes les cultures n'en ont pas un au
  // sens occidental) : seuls les prénoms sont requis.
  const hasName =
    Array.isArray(name.givenNames) &&
    name.givenNames.length > 0 &&
    Array.isArray(name.surnameParts);
  if (!hasName) return null;

  if (record.birthDate !== undefined && !isDateRange(record.birthDate)) {
    return null;
  }
  if (record.deathDate !== undefined && !isDateRange(record.deathDate)) {
    return null;
  }
  const gender = genderOrDefault(record.gender);
  if (record.gender !== undefined && !isGender(record.gender)) {
    return null;
  }
  if (
    record.birthPlace !== undefined &&
    typeof record.birthPlace !== "string"
  ) {
    return null;
  }
  if (
    record.deathPlace !== undefined &&
    typeof record.deathPlace !== "string"
  ) {
    return null;
  }

  return {
    name,
    gender,
    ...(record.birthDate !== undefined ? { birthDate: record.birthDate } : {}),
    ...(record.birthPlace !== undefined
      ? { birthPlace: record.birthPlace.trim() }
      : {}),
    ...(record.deathDate !== undefined ? { deathDate: record.deathDate } : {}),
    ...(record.deathPlace !== undefined
      ? { deathPlace: record.deathPlace.trim() }
      : {}),
  };
}

export function genderOrDefault(value: unknown): Gender {
  return isGender(value) ? value : GENDERS.UNKNOWN;
}

/**
 * Nom dérivé d'un arbre à partir du brouillon de la personne souche :
 * « Famille <nom de famille> » si un nom de famille est fourni, sinon la
 * forme d'affichage complète du nom.
 */
export function draftTreeName(draft: PersonDraft): string {
  const surname = draft.name.surnameParts.join(" ").trim();
  if (surname) return `Famille ${surname}`;
  const name = createName(draft.name);
  return name.displayForm;
}