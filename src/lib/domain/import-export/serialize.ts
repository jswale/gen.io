// Sérialisation d'export (plan.md §12). Le JSON natif préserve la richesse ;
// le CSV couvre les personnes (colonnes stables).

import type { GedcomParsed } from "./gedcom";

export type ExportPerson = {
  id: string;
  slug: string;
  givenNames: string[];
  surnameParts: string[];
  displayForm: string;
  birthYear?: number;
  deathYear?: number;
  treeIds: string[];
};

export type ExportTree = {
  id: string;
  name: string;
  slug: string;
};

export function serializeJson(payload: unknown): string {
  return JSON.stringify(payload, null, 2);
}

export function serializeCsvPersons(persons: ExportPerson[]): string {
  const header = ["id", "slug", "givenNames", "surnameParts", "displayForm", "birthYear", "deathYear"];
  const rows = persons.map((p) =>
    [
      p.id,
      p.slug,
      p.givenNames.join(" "),
      p.surnameParts.join(" "),
      p.displayForm,
      p.birthYear ?? "",
      p.deathYear ?? "",
    ]
      .map(csvEscape)
      .join(","),
  );
  return [header.join(","), ...rows].join("\n");
}

function csvEscape(value: string | number): string {
  const s = String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export type GedcomExportOptions = {
  /** Indique les pertes de représentation lors d'un round-trip. */
  warnings: string[];
};

/** Convertit les personnes/arbres en GEDCOM 5.5 (avec xref dérivés). */
export function toGedcom(payload: {
  trees: ExportTree[];
  persons: ExportPerson[];
}): { content: string; warnings: string[] } {
  const warnings: string[] = [];
  const lines: string[] = ["0 HEAD", "1 SOUR GENEALOGIE_V1", "1 GEDC", "2 VERS 5.5"];

  for (const tree of payload.trees) {
    lines.push(`0 @T${tree.id}@ SUBM`, `1 NAME ${tree.name}`);
  }

  for (const person of payload.persons) {
    const xref = `P${person.id}`;
    lines.push(`0 @${xref}@ INDI`);
    const name = `${person.givenNames.join(" ")} /${person.surnameParts.join(" ")}/`.trim();
    lines.push(`1 NAME ${name}`);
    if (person.birthYear) {
      lines.push(`1 BIRT`, `2 DATE ${person.birthYear}`);
    }
    if (person.deathYear) {
      lines.push(`1 DEAT`, `2 DATE ${person.deathYear}`);
    }
  }

  if (payload.persons.some((p) => !p.givenNames.length || !p.surnameParts.length)) {
    warnings.push("Certains noms sont incomplets : GEDCOM impose un nom de famille.");
  }

  return { content: lines.join("\n"), warnings };
}

export function gedcomRoundTrip(parsed: GedcomParsed): { content: string; warnings: string[] } {
  return toGedcom({
    trees: [],
    persons: parsed.persons.map((p) => ({
      id: p.xref,
      slug: p.xref,
      givenNames: p.givenNames,
      surnameParts: p.surnameParts,
      displayForm: `${p.givenNames.join(" ")} ${p.surnameParts.join(" ")}`.trim(),
      birthYear: p.birthDate?.year,
      deathYear: p.deathDate?.year,
      treeIds: [],
    })),
  });
}