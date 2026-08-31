// Modèle des sources (voir plan.md §8) : Source → Citation → Assertion.
// Une source est le document/fonds ; une citation est l'emplacement précis
// dans la source ; une assertion est une affirmation sourcée sur une personne.

export const SOURCE_TYPES = {
  REGISTRY: "REGISTRY", // registre (paroissial, civil…)
  DOCUMENT: "DOCUMENT", // acte, contrat…
  BOOK: "BOOK",
  NEWSPAPER: "NEWSPAPER",
  LETTER: "LETTER",
  PHOTO: "PHOTO",
  WEBSITE: "WEBSITE",
  ORAL: "ORAL", // témoignage oral
  OTHER: "OTHER",
} as const;

export type SourceType = (typeof SOURCE_TYPES)[keyof typeof SOURCE_TYPES];

export type SourceInput = {
  treeId: string;
  title: string;
  type: SourceType;
  reference?: string;
  repository?: string;
};

export const ASSERTION_PREDICATES = {
  BIRTH_DATE: "BIRTH_DATE",
  BIRTH_PLACE: "BIRTH_PLACE",
  DEATH_DATE: "DEATH_DATE",
  DEATH_PLACE: "DEATH_PLACE",
  MARRIAGE_DATE: "MARRIAGE_DATE",
  OCCUPATION: "OCCUPATION",
  RESIDENCE: "RESIDENCE",
  NAME: "NAME",
  OTHER: "OTHER",
} as const;

export type AssertionPredicate =
  (typeof ASSERTION_PREDICATES)[keyof typeof ASSERTION_PREDICATES];

export const ASSERTION_CONFIDENCE = {
  UNKNOWN: "UNKNOWN",
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
} as const;

export type AssertionConfidence =
  (typeof ASSERTION_CONFIDENCE)[keyof typeof ASSERTION_CONFIDENCE];

export type AssertionInput = {
  treeId: string;
  subjectId: string; // la personne concernée
  predicate: AssertionPredicate;
  value: string;
  sourceId: string;
  citationId?: string;
  confidence: AssertionConfidence;
  notes?: string;
};

export function isSourceType(value: unknown): value is SourceType {
  return Object.values(SOURCE_TYPES).includes(value as SourceType);
}

export function isAssertionPredicate(value: unknown): value is AssertionPredicate {
  return Object.values(ASSERTION_PREDICATES).includes(
    value as AssertionPredicate,
  );
}

export function isAssertionConfidence(
  value: unknown,
): value is AssertionConfidence {
  return Object.values(ASSERTION_CONFIDENCE).includes(
    value as AssertionConfidence,
  );
}

export function confidenceLabel(confidence: AssertionConfidence): string {
  switch (confidence) {
    case ASSERTION_CONFIDENCE.HIGH:
      return "Fiable";
    case ASSERTION_CONFIDENCE.MEDIUM:
      return "Probable";
    case ASSERTION_CONFIDENCE.LOW:
      return "Basse confiance";
    default:
      return "Inconnue";
  }
}