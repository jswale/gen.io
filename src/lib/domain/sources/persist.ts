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
  sourceId?: string;
  /** Titre libre : si `sourceId` est absent, la source est retrouvée (ou
   * créée) par ce titre dans l'arbre — évite d'imposer le choix d'une source
   * existante pour une simple référence saisie à la volée. */
  sourceTitle?: string;
  citationId?: string;
  eventId?: string;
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
  const hasSourceId = typeof record.sourceId === "string" && record.sourceId.length > 0;
  const hasSourceTitle =
    typeof record.sourceTitle === "string" && record.sourceTitle.trim().length > 0;
  if (!hasSourceId && !hasSourceTitle) {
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
    ...(hasSourceId ? { sourceId: record.sourceId } : {}),
    ...(!hasSourceId && hasSourceTitle
      ? { sourceTitle: (record.sourceTitle as string).trim() }
      : {}),
    ...(record.citationId !== undefined && typeof record.citationId === "string"
      ? { citationId: record.citationId }
      : {}),
    ...(record.eventId !== undefined && typeof record.eventId === "string"
      ? { eventId: record.eventId }
      : {}),
    confidence: record.confidence,
    ...(record.notes !== undefined && typeof record.notes === "string"
      ? { notes: record.notes.trim() || undefined }
      : {}),
  };
}