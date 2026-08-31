// Modèle de dates : valeurs partielles (jour/mois/année), approximatives
// (avant/après/vers) et intervalles. Voir plan.md §5 et §21 (Dates).

export type DateValue = {
  year: number;
  month?: number;
  day?: number;
  /** Marque une date approximative (« vers »). */
  approximate?: boolean;
  /** Position de l'incertitude par rapport à la valeur. */
  qualifier?: "before" | "after" | "around";
};

export type DateRange = {
  start?: DateValue;
  end?: DateValue;
};

export function isDateValue(value: unknown): value is DateValue {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<DateValue>;
  if (typeof record.year !== "number" || !Number.isInteger(record.year)) {
    return false;
  }
  if (record.month !== undefined) {
    if (
      typeof record.month !== "number" ||
      !Number.isInteger(record.month) ||
      record.month < 1 ||
      record.month > 12
    ) {
      return false;
    }
  }
  if (record.day !== undefined) {
    if (
      typeof record.day !== "number" ||
      !Number.isInteger(record.day) ||
      record.day < 1 ||
      record.day > 31
    ) {
      return false;
    }
  }
  if (
    record.qualifier !== undefined &&
    !["before", "after", "around"].includes(record.qualifier)
  ) {
    return false;
  }
  return true;
}

export function isDateRange(value: unknown): value is DateRange {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<DateRange>;
  if (record.start !== undefined && !isDateValue(record.start)) return false;
  if (record.end !== undefined && !isDateValue(record.end)) return false;
  return record.start !== undefined || record.end !== undefined;
}

const MONTHS_FR = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

/** Formate une valeur de date en français (« 3 mars 1800 », « vers 1800 »). */
export function formatDateValue(value: DateValue): string {
  const prefix =
    value.qualifier === "before"
      ? "avant "
      : value.qualifier === "after"
        ? "après "
        : value.approximate
          ? "vers "
          : "";

  if (value.year === 0) return "date inconnue";

  if (value.month && value.day) {
    return `${prefix}${value.day} ${MONTHS_FR[value.month - 1]} ${value.year}`;
  }
  if (value.month) {
    return `${prefix}${MONTHS_FR[value.month - 1]} ${value.year}`;
  }
  return `${prefix}${value.year}`;
}

/** Formate un intervalle (« 1800–1815 », « mars 1800 – vers 1805 »). */
export function formatDateRange(range: DateRange): string {
  if (range.start && range.end) {
    return `${formatDateValue(range.start)} – ${formatDateValue(range.end)}`;
  }
  if (range.start) return formatDateValue(range.start);
  if (range.end) return formatDateValue(range.end);
  return "date inconnue";
}

function valueKey(value: DateValue): number {
  const year = value.year < 0 ? value.year * 1_000_000 : value.year * 100_000;
  const month = (value.month ?? 1) * 100;
  const day = value.day ?? 1;
  return year + month + day;
}

/**
 * Comparaison ordonnable d'une valeur de date. Les dates partielles sont
 * traitées au plus précis (une date partielle avant une date complète si
 * leurs champs communs sont égaux).
 */
export function compareDateValue(a: DateValue, b: DateValue): number {
  return valueKey(a) - valueKey(b);
}

/**
 * Clé numérique de tri d'un intervalle : trie par début puis par fin.
 * Les intervalles sans début sont triés par leur fin.
 */
export function rangeSortKey(range: DateRange): number {
  if (range.start) return valueKey(range.start) * 2;
  if (range.end) return valueKey(range.end) * 2 + 1;
  return Number.MAX_SAFE_INTEGER;
}