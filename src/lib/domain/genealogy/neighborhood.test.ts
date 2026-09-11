import { describe, expect, it } from "vitest";
import { computeBoundaryFlags } from "./neighborhood";
import type { GenealogyRelation } from "./tree";

function parentChild(
  id: string,
  parents: string[],
  child: string,
): GenealogyRelation {
  return {
    id,
    type: "PARENT_CHILD",
    participations: [
      ...parents.map((p) => ({ personId: p, role: "PARENT" as const })),
      { personId: child, role: "CHILD" as const },
    ],
  };
}

describe("computeBoundaryFlags", () => {
  it("marque hasMoreAncestors quand un parent n'est pas inclus", () => {
    const flags = computeBoundaryFlags(
      ["child"],
      [parentChild("r1", ["missing-parent"], "child")],
    );
    expect(flags.get("child")).toEqual({
      hasMoreAncestors: true,
      hasMoreDescendants: false,
    });
  });

  it("marque hasMoreDescendants quand un enfant n'est pas inclus", () => {
    const flags = computeBoundaryFlags(
      ["parent"],
      [parentChild("r1", ["parent"], "missing-child")],
    );
    expect(flags.get("parent")).toEqual({
      hasMoreAncestors: false,
      hasMoreDescendants: true,
    });
  });

  it("ne marque rien quand parents et enfants sont tous inclus", () => {
    const flags = computeBoundaryFlags(
      ["parent", "child"],
      [parentChild("r1", ["parent"], "child")],
    );
    expect(flags.get("parent")).toEqual({
      hasMoreAncestors: false,
      hasMoreDescendants: false,
    });
    expect(flags.get("child")).toEqual({
      hasMoreAncestors: false,
      hasMoreDescendants: false,
    });
  });

  it("donne une entrée par défaut à chaque personne incluse, même sans relation", () => {
    const flags = computeBoundaryFlags(["lonely"], []);
    expect(flags.get("lonely")).toEqual({
      hasMoreAncestors: false,
      hasMoreDescendants: false,
    });
  });

  it("gère un couple de parents dont un seul est inclus", () => {
    const flags = computeBoundaryFlags(
      ["father", "child"],
      [parentChild("r1", ["father", "mother"], "child")],
    );
    expect(flags.get("child")!.hasMoreAncestors).toBe(true);
    // Le père, inclus, n'a pas de flag hasMoreDescendants car son seul
    // enfant connu (child) est inclus.
    expect(flags.get("father")!.hasMoreDescendants).toBe(false);
  });

  it("ignore les relations UNION", () => {
    const flags = computeBoundaryFlags(
      ["a"],
      [
        {
          id: "u1",
          type: "UNION",
          participations: [
            { personId: "a", role: "SPOUSE" },
            { personId: "missing-spouse", role: "SPOUSE" },
          ],
        },
      ],
    );
    expect(flags.get("a")).toEqual({
      hasMoreAncestors: false,
      hasMoreDescendants: false,
    });
  });
});
