import { RELATION_CERTAINTY, RELATION_ROLES, RELATION_TYPES, type RelationCertainty } from "@/lib/domain/relations/relation";

// Les types de relation, rôles et certitudes sont stockés en String
// (SQLite ne supporte pas les enums Prisma). Ce module définit les formes
// persistées et la validation des entrées.

export type ParticipationRecord = {
  personId: string;
  role: string;
  sequence?: number | null;
};

export type RelationRecord = {
  treeId: string;
  type: string;
  certainty: string;
  participations: ParticipationRecord[];
};

export function parseRelationInput(value: unknown): RelationRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Partial<RelationRecord>;

  const type = record.type;
  if (typeof type !== "string" || !Object.values(RELATION_TYPES).includes(type as never)) {
    return null;
  }

  const certainty = record.certainty;
  if (
    typeof certainty !== "string" ||
    !Object.values(RELATION_CERTAINTY).includes(certainty as never)
  ) {
    return null;
  }

  const treeId = record.treeId;
  if (typeof treeId !== "string" || treeId.length === 0) return null;

  if (!Array.isArray(record.participations) || record.participations.length < 2) {
    return null;
  }

  const participations: ParticipationRecord[] = [];
  for (const item of record.participations) {
    if (typeof item !== "object" || item === null) return null;
    const p = item as Partial<ParticipationRecord>;
    if (typeof p.personId !== "string" || p.personId.length === 0) return null;
    if (typeof p.role !== "string" || !Object.values(RELATION_ROLES).includes(p.role as never)) {
      return null;
    }
    if (p.sequence !== undefined && p.sequence !== null && typeof p.sequence !== "number") {
      return null;
    }
    participations.push({
      personId: p.personId,
      role: p.role,
      ...(p.sequence !== undefined && p.sequence !== null
        ? { sequence: p.sequence }
        : {}),
    });
  }

  return { treeId, type, certainty, participations };
}

export function certaintyLabel(certainty: string): string {
  switch (certainty as RelationCertainty) {
    case RELATION_CERTAINTY.HIGH:
      return "Fiable";
    case RELATION_CERTAINTY.MEDIUM:
      return "Probable";
    case RELATION_CERTAINTY.LOW:
      return "Hypothétique";
    default:
      return "Inconnue";
  }
}