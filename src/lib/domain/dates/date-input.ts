// Saisie de date en texte libre (voir `DateValueField`, le composant partagé
// par tous les formulaires qui demandent une date : faits, ajout rapide de
// personne, assistant de création d'arbre).

import type { DateValue } from "@/lib/domain/dates/date";

export type DateTextParseResult = { ok: true; value?: DateValue } | { ok: false };

/** Valide et convertit le texte d'un champ date en DateValue. Accepte une
 * année seule (« 1928 »), un mois/année (« 03/1928 ») ou un jour/mois/année
 * complet (« 05/03/1928 ») — on ne connaît pas toujours la date complète.
 * Vide = pas de date renseignée, ce qui est autorisé. */
export function parseDateText(input: string): DateTextParseResult {
  const trimmed = input.trim();
  if (trimmed === "") return { ok: true, value: undefined };

  const full = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (full) {
    const day = parseInt(full[1], 10);
    const month = parseInt(full[2], 10);
    const year = parseInt(full[3], 10);
    if (month < 1 || month > 12) return { ok: false };
    const daysInMonth = new Date(year, month, 0).getDate();
    if (day < 1 || day > daysInMonth) return { ok: false };
    return { ok: true, value: { year, month, day } };
  }

  const monthYear = /^(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (monthYear) {
    const month = parseInt(monthYear[1], 10);
    const year = parseInt(monthYear[2], 10);
    if (month < 1 || month > 12) return { ok: false };
    return { ok: true, value: { year, month } };
  }

  const yearOnly = /^(\d{4})$/.exec(trimmed);
  if (yearOnly) {
    return { ok: true, value: { year: parseInt(yearOnly[1], 10) } };
  }

  return { ok: false };
}

/** Reconstruit le texte d'un champ date (jj/mm/aaaa, mm/aaaa ou aaaa) à
 * partir d'une DateValue existante, pour pré-remplir un formulaire en
 * édition. */
export function formatDateValueForInput(value: DateValue | undefined): string {
  if (!value) return "";
  if (value.day && value.month) {
    return `${String(value.day).padStart(2, "0")}/${String(value.month).padStart(2, "0")}/${value.year}`;
  }
  if (value.month) {
    return `${String(value.month).padStart(2, "0")}/${value.year}`;
  }
  return String(value.year);
}
