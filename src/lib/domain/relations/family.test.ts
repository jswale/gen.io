import { describe, expect, it } from "vitest";
import { RELATION_CERTAINTY, RELATION_ROLES, RELATION_TYPES } from "./relation";
import { buildFamilyView, type PersonRef, type RelationRef } from "./family";

const a: PersonRef = { id: "a", slug: "alice", displayForm: "Alice Martin" };
const b: PersonRef = { id: "b", slug: "bob", displayForm: "Bob Martin" };
const c: PersonRef = { id: "c", slug: "carol", displayForm: "Carol Martin" };
const d: PersonRef = { id: "d", slug: "dave", displayForm: "Dave Martin" };

function union(id: string, spouse1: PersonRef, spouse2: PersonRef): RelationRef {
  return {
    id,
    type: RELATION_TYPES.UNION,
    certainty: RELATION_CERTAINTY.HIGH,
    participations: [
      { person: spouse1, role: RELATION_ROLES.SPOUSE },
      { person: spouse2, role: RELATION_ROLES.SPOUSE },
    ],
  };
}

function parentChild(parent: PersonRef, child: PersonRef): RelationRef {
  return {
    id: `pc-${parent.id}-${child.id}`,
    type: RELATION_TYPES.PARENT_CHILD,
    certainty: RELATION_CERTAINTY.HIGH,
    participations: [
      { person: parent, role: RELATION_ROLES.PARENT },
      { person: child, role: RELATION_ROLES.CHILD },
    ],
  };
}

describe("buildFamilyView", () => {
  it("retourne un noyau familial pour chaque union", () => {
    const units = buildFamilyView([union("u1", a, b)]);
    expect(units).toHaveLength(1);
    expect(units[0].spouses).toEqual([a, b]);
    expect(units[0].children).toEqual([]);
    expect(units[0].halfSiblings).toEqual([]);
  });

  it("rattache les enfants communs au couple", () => {
    const units = buildFamilyView([
      union("u1", a, b),
      parentChild(a, c),
      parentChild(b, c),
    ]);
    expect(units).toHaveLength(1);
    expect(units[0].children.map((p) => p.id)).toEqual(["c"]);
    expect(units[0].halfSiblings).toEqual([]);
  });

  it("détecte les demi-fratries (enfant d'un seul conjoint)", () => {
    // Bob a un enfant Carol avec un autre partenaire ; l'unité Alice-Bob
    // doit présenter Carol comme demi-fratrie.
    const units = buildFamilyView([
      union("u1", a, b),
      parentChild(a, c),
      parentChild(b, c),
      parentChild(b, d), // enfant de Bob seul → demi-fratrie de Carol
    ]);

    expect(units[0].children.map((p) => p.id)).toEqual(["c"]);
    expect(units[0].halfSiblings).toHaveLength(1);
    expect(units[0].halfSiblings[0]).toMatchObject({
      parentId: "b",
      child: d,
    });
  });

  it("ne crée pas d'unité sans union", () => {
    const units = buildFamilyView([parentChild(a, c)]);
    expect(units).toHaveLength(0);
  });

  it("ignore une union mal formée (spouses manquants)", () => {
    const bad: RelationRef = {
      id: "u2",
      type: RELATION_TYPES.UNION,
      certainty: RELATION_CERTAINTY.MEDIUM,
      participations: [{ person: a, role: RELATION_ROLES.SPOUSE }],
    };
    const units = buildFamilyView([bad]);
    expect(units).toHaveLength(1);
    expect(units[0].spouses).toBeNull();
  });
});