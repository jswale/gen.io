import { describe, expect, it } from "vitest";
import {
  EVENT_ROLES,
  EVENT_TYPES,
  validateEvent,
} from "./event";

describe("validateEvent", () => {
  it("accepte un événement minimal", () => {
    const result = validateEvent({
      type: EVENT_TYPES.BIRTH,
      personId: "a",
      treeId: "t1",
    });
    expect(result).toEqual({ ok: true });
  });

  it("accepte un événement avec date et lieu", () => {
    const result = validateEvent({
      type: EVENT_TYPES.MARRIAGE,
      personId: "a",
      treeId: "t1",
      date: { start: { year: 1800, approximate: true } },
      placeId: "p1",
      participants: [
        { personId: "a", role: EVENT_ROLES.PRIMARY },
        { personId: "b", role: EVENT_ROLES.SPOUSE },
      ],
    });
    expect(result).toEqual({ ok: true });
  });

  it("rejette un type inconnu", () => {
    const result = validateEvent({
      type: "FOO" as never,
      personId: "a",
      treeId: "t1",
    });
    expect(result.ok).toBe(false);
  });

  it("rejette une date invalide", () => {
    const result = validateEvent({
      type: EVENT_TYPES.BIRTH,
      personId: "a",
      treeId: "t1",
      date: { start: { year: "x" as never } },
    });
    expect(result.ok).toBe(false);
  });

  it("rejette un participant en double", () => {
    const result = validateEvent({
      type: EVENT_TYPES.MARRIAGE,
      personId: "a",
      treeId: "t1",
      participants: [
        { personId: "a", role: EVENT_ROLES.PRIMARY },
        { personId: "a", role: EVENT_ROLES.WITNESS },
      ],
    });
    expect(result.ok).toBe(false);
  });

  it("rejette un rôle inconnu", () => {
    const result = validateEvent({
      type: EVENT_TYPES.BIRTH,
      personId: "a",
      treeId: "t1",
      participants: [{ personId: "a", role: "FOO" as never }],
    });
    expect(result.ok).toBe(false);
  });
});