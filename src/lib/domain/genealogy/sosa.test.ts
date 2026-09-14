import { describe, expect, it } from "vitest";
import { computeSosaNumbers } from "./sosa";
import { GENDERS } from "@/lib/domain/persons/gender";

const genderOf =
  (genders: Record<string, string>) =>
  (id: string): string | undefined =>
    genders[id];

describe("computeSosaNumbers", () => {
  it("attribue le numéro 1 à la racine sans aucun parent connu", () => {
    const sosa = computeSosaNumbers("root", [], () => undefined);
    expect(sosa.get("root")).toBe(1);
    expect(sosa.size).toBe(1);
  });

  it("attribue 2 au père et 3 à la mère de la racine", () => {
    const edges = [
      { parentId: "pere", childId: "root" },
      { parentId: "mere", childId: "root" },
    ];
    const sosa = computeSosaNumbers(
      "root",
      edges,
      genderOf({ pere: GENDERS.MALE, mere: GENDERS.FEMALE }),
    );
    expect(sosa.get("root")).toBe(1);
    expect(sosa.get("pere")).toBe(2);
    expect(sosa.get("mere")).toBe(3);
  });

  it("remonte sur plusieurs générations (grands-parents en 4/5/6/7)", () => {
    const edges = [
      { parentId: "pere", childId: "root" },
      { parentId: "mere", childId: "root" },
      { parentId: "pgp", childId: "pere" },
      { parentId: "pgm", childId: "pere" },
      { parentId: "mgp", childId: "mere" },
      { parentId: "mgm", childId: "mere" },
    ];
    const sosa = computeSosaNumbers(
      "root",
      edges,
      genderOf({
        pere: GENDERS.MALE,
        mere: GENDERS.FEMALE,
        pgp: GENDERS.MALE,
        pgm: GENDERS.FEMALE,
        mgp: GENDERS.MALE,
        mgm: GENDERS.FEMALE,
      }),
    );
    expect(sosa.get("pgp")).toBe(4);
    expect(sosa.get("pgm")).toBe(5);
    expect(sosa.get("mgp")).toBe(6);
    expect(sosa.get("mgm")).toBe(7);
  });

  it("place une mère seule connue (sans père) en numéro impair (2n+1), pas pair", () => {
    const edges = [{ parentId: "mere", childId: "root" }];
    const sosa = computeSosaNumbers("root", edges, genderOf({ mere: GENDERS.FEMALE }));
    expect(sosa.get("mere")).toBe(3);
  });

  it("place un père seul connu (sans mère) en numéro pair (2n)", () => {
    const edges = [{ parentId: "pere", childId: "root" }];
    const sosa = computeSosaNumbers("root", edges, genderOf({ pere: GENDERS.MALE }));
    expect(sosa.get("pere")).toBe(2);
  });

  it("ordonne deux parents de genre inconnu de façon déterministe (tri par id)", () => {
    const edges = [
      { parentId: "zzz", childId: "root" },
      { parentId: "aaa", childId: "root" },
    ];
    const sosa = computeSosaNumbers("root", edges, () => undefined);
    expect(sosa.get("aaa")).toBe(2);
    expect(sosa.get("zzz")).toBe(3);
  });

  it("n'inclut ni conjoint ni fratrie ni descendant", () => {
    const edges = [
      { parentId: "pere", childId: "root" },
      { parentId: "root", childId: "enfant" },
    ];
    const sosa = computeSosaNumbers("root", edges, genderOf({ pere: GENDERS.MALE }));
    expect(sosa.has("enfant")).toBe(false);
    expect(sosa.size).toBe(2);
  });

  it("ignore une boucle aberrante sans boucler indéfiniment", () => {
    const edges = [
      { parentId: "a", childId: "root" },
      { parentId: "root", childId: "a" },
    ];
    const sosa = computeSosaNumbers("root", edges, () => undefined);
    expect(sosa.get("root")).toBe(1);
    expect(sosa.get("a")).toBe(2);
  });
});
