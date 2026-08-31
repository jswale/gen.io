import {
  ASSERTION_CONFIDENCE,
  ASSERTION_PREDICATES,
  SOURCE_TYPES,
} from "@/lib/domain/sources/source";

// Sérialisation des sources, citations et assertions. Les enums sont
// stockés en String (SQLite) et validés côté domaine.

export type SourceRecord = {
  treeId: string;
  title: string;
  type: string;
  reference?: string;
  repository?: string;
};

export function parseSourceInput(value: unknown): SourceRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Partial<SourceRecord>;

  if (typeof record.treeId !== "string" || record.treeId.length === 0) {
    return null;
  }
  if (typeof record.title !== "string" || record.title.trim().length === 0) {
    return null;
  }
  if (
    typeof record.type !== "string" ||
    !Object.values(SOURCE_TYPES).includes(record.type as never)
  ) {
    return null;
  }

  return {
    treeId: record.treeId,
    title: record.title.trim(),
    type: record.type,
    ...(record.reference !== undefined && typeof record.reference === "string"
      ? { reference: record.reference.trim() || undefined }
      : {}),
    ...(record.repository !== undefined && typeof record.repository === "string"
      ? { repository: record.repository.trim() || undefined }
      : {}),
  };
}

export type CitationRecord = {
  sourceId: string;
  location: string;
};

export function parseCitationInput(value: unknown): CitationRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Partial<CitationRecord>;
  if (typeof record.sourceId !== "string" || record.sourceId.length === 0) {
    return null;
  }
  if (
    typeof record.location !== "string" ||
    record.location.trim().length === 0
  ) {
    return null;
  }
  return { sourceId: record.sourceId, location: record.location.trim() };
}

export type AssertionRecord = {
  treeId: string;
  subjectId: string;
  predicate: string;
  value: string;
  sourceId: string;
  citationId?: string;
  confidence: string;
  notes?: string;
};

export function parseAssertionInput(value: unknown): AssertionRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Partial<AssertionRecord>;

  if (typeof record.treeId !== "string" || record.treeId.length === 0) {
    return null;
  }
  if (typeof record.subjectId !== "string" || record.subjectId.length === 0) {
    return null;
  }
  if (
    typeof record.predicate !== "string" ||
    !Object.values(ASSERTION_PREDICATES).includes(record.predicate as never)
  ) {
    return null;
  }
  if (typeof record.value !== "string" || record.value.trim().length === 0) {
    return null;
  }
  if (typeof record.sourceId !== "string" || record.sourceId.length === 0) {
    return null;
  }
  if (
    typeof record.confidence !== "string" ||
    !Object.values(ASSERTION_CONFIDENCE).includes(record.confidence as never)
  ) {
    return null;
  }

  return {
    treeId: record.treeId,
    subjectId: record.subjectId,
    predicate: record.predicate,
    value: record.value.trim(),
    sourceId: record.sourceId,
    ...(record.citationId !== undefined && typeof record.citationId === "string"
      ? { citationId: record.citationId }
      : {}),
    confidence: record.confidence,
    ...(record.notes !== undefined && typeof record.notes === "string"
      ? { notes: record.notes.trim() || undefined }
      : {}),
  };
}