// Modèle de noms culturellement neutre (voir plan.md §4).
// La forme originale reste disponible ; la normalisation ne sert qu'à
// l'affichage et à la recherche, jamais à détruire l'information.

export type NameInput = {
  givenNames: string[];
  surnameParts: string[];
  prefix?: string;
  suffix?: string;
  originalForm?: string;
};

export type Name = {
  givenNames: string[];
  surnameParts: string[];
  prefix?: string;
  suffix?: string;
  originalForm?: string;
  displayForm: string;
  normalized: string;
};

/** Marqueur affiché lorsqu'un élément du nom est inconnu. */
export const UNKNOWN_ELEMENT = "?";

export function buildDisplayForm(input: NameInput): string {
  const given = cleanParts(input.givenNames).join(" ");
  const surname = [
    cleanValue(input.prefix),
    ...cleanParts(input.surnameParts),
  ]
    .filter(Boolean)
    .join(" ");
  const suffix = cleanValue(input.suffix);

  const parts = [given, surname].filter(Boolean);
  const base = parts.length > 0 ? parts.join(" ") : input.originalForm?.trim() ?? "";
  return [base, suffix].filter(Boolean).join(" ");
}

export function normalizeForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "oe")
    .replace(/[^a-z0-9\s'-]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function createName(input: NameInput): Name {
  const displayForm = buildDisplayForm(input);
  return {
    ...input,
    displayForm,
    normalized: normalizeForSearch((displayForm || input.originalForm) ?? ""),
  };
}

function cleanValue(value?: string): string {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

function cleanParts(parts: string[]): string[] {
  return parts.map(cleanValue).filter(Boolean);
}