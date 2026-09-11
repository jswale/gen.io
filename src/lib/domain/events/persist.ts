import {
  isDateRange,
  type DateRange,
} from "@/lib/domain/dates/date";
import {
  EVENT_ROLES,
  EVENT_TYPES,
  type EventRole,
  type EventType,
} from "@/lib/domain/events/event";
import { PLACE_TYPES, type PlaceType } from "@/lib/domain/places/place";

// Sérialisation des événements et lieux. Les types, dates et rôles sont
// stockés en String/Json (SQLite n'a ni enums ni types dates riches).

export type EventRecord = {
  treeId: string;
  type: string;
  title?: string;
  date?: DateRange;
  placeId?: string;
  description?: string;
  personId: string;
  participants: {
    personId: string;
    role: string;
  }[];
};

export function parseEventInput(value: unknown): EventRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Partial<EventRecord>;

  if (typeof record.treeId !== "string" || record.treeId.length === 0) {
    return null;
  }
  if (
    typeof record.type !== "string" ||
    !Object.values(EVENT_TYPES).includes(record.type as EventType)
  ) {
    return null;
  }
  if (
    record.date !== undefined &&
    !isDateRange(record.date)
  ) {
    return null;
  }
  if (
    record.placeId !== undefined &&
    (typeof record.placeId !== "string" || record.placeId.length === 0)
  ) {
    return null;
  }
  if (
    record.description !== undefined &&
    typeof record.description !== "string"
  ) {
    return null;
  }
  if (record.title !== undefined && typeof record.title !== "string") {
    return null;
  }
  if (typeof record.personId !== "string" || record.personId.length === 0) {
    return null;
  }

  let participants: EventRecord["participants"] = [];
  if (record.participants !== undefined) {
    if (!Array.isArray(record.participants)) return null;
    participants = [];
    for (const item of record.participants) {
      if (typeof item !== "object" || item === null) return null;
      const p = item as Partial<EventRecord["participants"][number]>;
      if (typeof p.personId !== "string" || p.personId.length === 0) return null;
      if (
        typeof p.role !== "string" ||
        !Object.values(EVENT_ROLES).includes(p.role as EventRole)
      ) {
        return null;
      }
      participants.push({ personId: p.personId, role: p.role });
    }
  }

  return {
    treeId: record.treeId,
    type: record.type,
    ...(record.title !== undefined ? { title: record.title } : {}),
    ...(record.date !== undefined ? { date: record.date } : {}),
    ...(record.placeId !== undefined ? { placeId: record.placeId } : {}),
    ...(record.description !== undefined
      ? { description: record.description }
      : {}),
    personId: record.personId,
    participants,
  };
}

export type PlaceRecord = {
  treeId: string;
  name: string;
  type: string;
  parentPlaceId?: string;
};

export function parsePlaceInput(value: unknown): PlaceRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Partial<PlaceRecord>;

  if (typeof record.treeId !== "string" || record.treeId.length === 0) {
    return null;
  }
  if (typeof record.name !== "string" || record.name.trim().length === 0) {
    return null;
  }
  if (
    typeof record.type !== "string" ||
    !Object.values(PLACE_TYPES).includes(record.type as PlaceType)
  ) {
    return null;
  }
  if (
    record.parentPlaceId !== undefined &&
    (typeof record.parentPlaceId !== "string" ||
      record.parentPlaceId.length === 0)
  ) {
    return null;
  }

  return {
    treeId: record.treeId,
    name: record.name.trim(),
    type: record.type,
    ...(record.parentPlaceId !== undefined
      ? { parentPlaceId: record.parentPlaceId }
      : {}),
  };
}

export function dateFromRange(range: DateRange | undefined): unknown {
  if (!range) return undefined;
  return range;
}