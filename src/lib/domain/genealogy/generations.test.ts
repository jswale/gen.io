import { describe, expect, it } from "vitest";
import { computeGenerationCount, computePersonGenerations } from "./generations";

describe("computeGenerationCount", () => {
  it("renvoie 0 sans aucune relation parent-enfant", () => {
    expect(computeGenerationCount([])).toBe(0);
  });

  it("renvoie 2 pour un parent et son enfant", () => {
    expect(computeGenerationCount([{ parentId: "p1", childId: "c1" }])).toBe(2);
  });

  it("compte la chaîne la plus longue (arrière-grand-parent → petit-enfant)", () => {
    const edges = [
      { parentId: "ggp", childId: "gp" },
      { parentId: "gp", childId: "parent" },
      { parentId: "parent", childId: "child" },
    ];
    expect(computeGenerationCount(edges)).toBe(4);
  });

  it("prend la branche la plus profonde quand l'arbre est irrégulier", () => {
    // parent -> enfantA (feuille) ; parent -> enfantB -> petit-enfant
    const edges = [
      { parentId: "parent", childId: "enfantA" },
      { parentId: "parent", childId: "enfantB" },
      { parentId: "enfantB", childId: "petitEnfant" },
    ];
    expect(computeGenerationCount(edges)).toBe(3);
  });

  it("gère un enfant à deux parents sans compter deux fois la génération", () => {
    const edges = [
      { parentId: "pere", childId: "enfant" },
      { parentId: "mere", childId: "enfant" },
    ];
    expect(computeGenerationCount(edges)).toBe(2);
  });

  it("ignore une boucle aberrante sans boucler indéfiniment", () => {
    const edges = [
      { parentId: "a", childId: "b" },
      { parentId: "b", childId: "a" },
    ];
    expect(computeGenerationCount(edges)).toBe(1);
  });
});

describe("computePersonGenerations", () => {
  it("numérote chaque personne (1-based) selon sa profondeur", () => {
    const edges = [
      { parentId: "ggp", childId: "gp" },
      { parentId: "gp", childId: "parent" },
      { parentId: "parent", childId: "child" },
    ];
    const generations = computePersonGenerations(edges);
    expect(generations.get("ggp")).toBe(1);
    expect(generations.get("gp")).toBe(2);
    expect(generations.get("parent")).toBe(3);
    expect(generations.get("child")).toBe(4);
  });

  it("place un enfant à deux parents une génération après le plus profond des deux", () => {
    const edges = [
      { parentId: "grandpere", childId: "pere" },
      { parentId: "pere", childId: "enfant" },
      { parentId: "mere", childId: "enfant" },
    ];
    const generations = computePersonGenerations(edges);
    expect(generations.get("mere")).toBe(1);
    expect(generations.get("pere")).toBe(2);
    expect(generations.get("enfant")).toBe(3);
  });

  it("ne référence pas les personnes absentes de toute relation parent-enfant", () => {
    const generations = computePersonGenerations([{ parentId: "p1", childId: "c1" }]);
    expect(generations.has("isolee")).toBe(false);
  });
});
