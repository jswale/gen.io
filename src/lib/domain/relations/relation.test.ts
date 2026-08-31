import { describe, expect, it } from "vitest";
import {
  RELATION_CERTAINTY,
  RELATION_ROLES,
  RELATION_TYPES,
  validateRelation,
  type ParticipationInput,
} from "./relation";

function union(participations: ParticipationInput[]) {
  return validateRelation({
    type: RELATION_TYPES.UNION,
    certainty: RELATION_CERTAINTY.HIGH,
    treeId: "tree-1",
    participations,
  });
}

function parentChild(participations: ParticipationInput[]) {
  return validateRelation({
    type: RELATION_TYPES.PARENT_CHILD,
    certainty: RELATION_CERTAINTY.HIGH,
    treeId: "tree-1",
    participations,
  });
}

describe("validateRelation — invariants communs", () => {
  it("accepte une union valide", () => {
    const result = union([
      { personId: "a", role: RELATION_ROLES.SPOUSE },
      { personId: "b", role: RELATION_ROLES.SPOUSE },
    ]);
    expect(result).toEqual({ ok: true });
  });

  it("rejette une relation avec moins de deux participants", () => {
    const result = union([{ personId: "a", role: RELATION_ROLES.SPOUSE }]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join()).toContain("au moins deux personnes");
    }
  });

  it("rejette l'auto-référence (même personne deux fois)", () => {
    const result = parentChild([
      { personId: "a", role: RELATION_ROLES.PARENT },
      { personId: "a", role: RELATION_ROLES.CHILD },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join()).toContain("deux fois");
    }
  });

  it("rejette un type inconnu", () => {
    const result = validateRelation({
      type: "FOO" as never,
      certainty: RELATION_CERTAINTY.HIGH,
      treeId: "tree-1",
      participations: [
        { personId: "a", role: RELATION_ROLES.SPOUSE },
        { personId: "b", role: RELATION_ROLES.SPOUSE },
      ],
    });
    expect(result.ok).toBe(false);
  });

  it("rejette une certitude inconnue", () => {
    const result = validateRelation({
      type: RELATION_TYPES.UNION,
      certainty: "CERTAIN" as never,
      treeId: "tree-1",
      participations: [
        { personId: "a", role: RELATION_ROLES.SPOUSE },
        { personId: "b", role: RELATION_ROLES.SPOUSE },
      ],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain("Certitude inconnue.");
    }
  });
});

describe("validateRelation — union", () => {
  it("rejette une union de plus de deux personnes", () => {
    const result = union([
      { personId: "a", role: RELATION_ROLES.SPOUSE },
      { personId: "b", role: RELATION_ROLES.SPOUSE },
      { personId: "c", role: RELATION_ROLES.SPOUSE },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join()).toContain("exactement deux");
    }
  });

  it("rejette une union avec des rôles non conjoints", () => {
    const result = union([
      { personId: "a", role: RELATION_ROLES.SPOUSE },
      { personId: "b", role: RELATION_ROLES.CHILD },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join()).toContain("que des conjoints");
    }
  });
});

describe("validateRelation — parent-enfant", () => {
  it("accepte une relation parent-enfant", () => {
    const result = parentChild([
      { personId: "a", role: RELATION_ROLES.PARENT },
      { personId: "b", role: RELATION_ROLES.CHILD },
    ]);
    expect(result).toEqual({ ok: true });
  });

  it("rejette une relation sans parent", () => {
    const result = parentChild([
      { personId: "a", role: RELATION_ROLES.CHILD },
      { personId: "b", role: RELATION_ROLES.CHILD },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join()).toContain("au moins un parent");
    }
  });

  it("rejette une relation sans enfant", () => {
    const result = parentChild([
      { personId: "a", role: RELATION_ROLES.PARENT },
      { personId: "b", role: RELATION_ROLES.PARENT },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join()).toContain("au moins un enfant");
    }
  });
});