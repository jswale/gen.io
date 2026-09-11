// Modèle des événements (voir plan.md §5-6). Un événement a un type,
// une date (DateRange), un lieu optionnel, des participants avec rôle.

import { isDateRange, type DateRange } from "@/lib/domain/dates/date";

export const EVENT_TYPES = {
  // Faits courants.
  BIRTH: "BIRTH",
  DEATH: "DEATH",
  MARRIAGE: "MARRIAGE",
  CUSTOM_EVENT: "CUSTOM_EVENT",
  // Faits « niche » (liste alignée sur les types de faits d'Ancestry).
  ADOPTION: "ADOPTION",
  ADDRESS: "ADDRESS",
  WEB_ADDRESS: "WEB_ADDRESS",
  ANNULMENT: "ANNULMENT",
  MARRIAGE_ARRANGEMENT: "MARRIAGE_ARRANGEMENT",
  ARRIVAL: "ARRIVAL",
  MARRIAGE_BANNS: "MARRIAGE_BANNS",
  BAPTISM: "BAPTISM",
  BAPTISM_LDS: "BAPTISM_LDS",
  ADULT_BAPTISM: "ADULT_BAPTISM",
  BAR_MITZVAH: "BAR_MITZVAH",
  BLESSING: "BLESSING",
  CASTE: "CASTE",
  CAUSE_OF_DEATH: "CAUSE_OF_DEATH",
  GRADUATION_CEREMONY: "GRADUATION_CEREMONY",
  CIRCUMCISION: "CIRCUMCISION",
  CONFIRMATION: "CONFIRMATION",
  CONFIRMATION_LDS: "CONFIRMATION_LDS",
  MARRIAGE_CONTRACT: "MARRIAGE_CONTRACT",
  CREMATION: "CREMATION",
  DIVORCE_FILING: "DIVORCE_FILING",
  DEPARTURE: "DEPARTURE",
  DESCRIPTION: "DESCRIPTION",
  DESTINATION: "DESTINATION",
  GRADUATION: "GRADUATION",
  DIVORCE: "DIVORCE",
  ENDOWMENT: "ENDOWMENT",
  ALSO_KNOWN_AS: "ALSO_KNOWN_AS",
  ELECTED: "ELECTED",
  EMAIL: "EMAIL",
  EMIGRATION: "EMIGRATION",
  EMPLOYMENT: "EMPLOYMENT",
  EXCOMMUNICATION: "EXCOMMUNICATION",
  ENGAGEMENT: "ENGAGEMENT",
  EDUCATION: "EDUCATION",
  FUNERAL: "FUNERAL",
  GENDER: "GENDER",
  MEDICAL_HISTORY: "MEDICAL_HISTORY",
  PROBATE: "PROBATE",
  NAMESAKE: "NAMESAKE",
  IMMIGRATION: "IMMIGRATION",
  MARRIAGE_LICENSE: "MARRIAGE_LICENSE",
  DNA_MARKERS: "DNA_MARKERS",
  MISSION: "MISSION",
  NATIONALITY: "NATIONALITY",
  NATURALIZATION: "NATURALIZATION",
  SOCIAL_SECURITY_NUMBER: "SOCIAL_SECURITY_NUMBER",
  MILITARY_ID_NUMBER: "MILITARY_ID_NUMBER",
  NAME: "NAME",
  ORDINATION: "ORDINATION",
  ORDINANCE: "ORDINANCE",
  ORIGIN: "ORIGIN",
  WEIGHT: "WEIGHT",
  PRE_ORDINANCES: "PRE_ORDINANCES",
  FIRST_COMMUNION: "FIRST_COMMUNION",
  PROPERTY: "PROPERTY",
  CENSUS: "CENSUS",
  RELIGION: "RELIGION",
  RETIREMENT: "RETIREMENT",
  SEALING_TO_SPOUSE: "SEALING_TO_SPOUSE",
  SEALING_TO_PARENTS: "SEALING_TO_PARENTS",
  SEPARATION: "SEPARATION",
  HEIGHT: "HEIGHT",
  PHONE: "PHONE",
  WILL: "WILL",
  TITLE: "TITLE",
  // Types historiques conservés pour compatibilité (déjà en base / GEDCOM).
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
  /** Nom du fait saisi par l'utilisateur — utilisé pour les événements
   * personnalisés (CUSTOM_EVENT), dont le type seul ne dit rien de la
   * nature du fait. */
  title?: string;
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