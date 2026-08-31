import { createName, type Name } from "@/lib/domain/names/name";

// Le Name est stocké en JSON dans Person.name (SQLite ne supporte pas les
// listes scalaires). Ce module définit la forme persistée et la validation.

export type NameRecord = {
  givenNames: string[];
  surnameParts: string[];
  prefix?: string;
  suffix?: string;
  originalForm?: string;
};

export function parseName(value: unknown): Name {
  if (typeof value !== "object" || value === null) {
    throw new Error("Nom invalide.");
  }
  const record = value as Partial<NameRecord>;
  return createName({
    givenNames: toArray(record.givenNames),
    surnameParts: toArray(record.surnameParts),
    prefix: toStringValue(record.prefix),
    suffix: toStringValue(record.suffix),
    originalForm: toStringValue(record.originalForm),
  });
}

export function serializeName(name: Name): NameRecord {
  return {
    givenNames: name.givenNames,
    surnameParts: name.surnameParts,
    ...(name.prefix ? { prefix: name.prefix } : {}),
    ...(name.suffix ? { suffix: name.suffix } : {}),
    ...(name.originalForm ? { originalForm: name.originalForm } : {}),
  };
}

export function parseNameInput(value: unknown): NameRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Partial<NameRecord>;
  const givenNames = toArray(record.givenNames);
  const surnameParts = toArray(record.surnameParts);
  if (givenNames.length === 0 && surnameParts.length === 0) return null;
  return {
    givenNames,
    surnameParts,
    prefix: toStringValue(record.prefix),
    suffix: toStringValue(record.suffix),
    originalForm: toStringValue(record.originalForm),
  };
}

function toArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function toStringValue(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}