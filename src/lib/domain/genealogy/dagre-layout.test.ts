import { describe, expect, it } from "vitest";
import { layoutGenealogyWithDagre } from "./dagre-layout";
import { buildGenealogyForest, type GenealogyPerson, type GenealogyRelation } from "./tree";

function p(id: string, gender = "UNKNOWN"): GenealogyPerson {
  return { id, slug: id, displayForm: id, gender };
}

function union(id: string, a: string, b: string): GenealogyRelation {
  return {
    id,
    type: "UNION",
    participations: [
      { personId: a, role: "SPOUSE" },
      { personId: b, role: "SPOUSE" },
    ],
  };
}

function parentChild(id: string, parents: string[], child: string): GenealogyRelation {
  return {
    id,
    type: "PARENT_CHILD",
    participations: [
      ...parents.map((personId) => ({ personId, role: "PARENT" })),
      { personId: child, role: "CHILD" },
    ],
  };
}

describe("layoutGenealogyWithDagre", () => {
  it("positionne chaque personne exactement une fois, avec des coordonnées finies", () => {
    const persons = [p("dad"), p("mom"), p("kid"), p("gp"), p("gm")];
    const relations = [
      union("u1", "dad", "mom"),
      parentChild("pc1", ["dad", "mom"], "kid"),
      parentChild("pc2", ["gp", "gm"], "dad"),
    ];
    const forest = buildGenealogyForest(persons, relations);
    const layout = layoutGenealogyWithDagre(forest);

    expect(layout.nodes.map((n) => n.id).sort()).toEqual(
      ["dad", "gm", "gp", "kid", "mom"].sort(),
    );
    for (const node of layout.nodes) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
    }
  });

  it("crée une arête union par couple et une arête child par lien parent-enfant", () => {
    const persons = [p("dad"), p("mom"), p("kid")];
    const relations = [union("u1", "dad", "mom"), parentChild("pc1", ["dad", "mom"], "kid")];
    const forest = buildGenealogyForest(persons, relations);
    const layout = layoutGenealogyWithDagre(forest);

    const unionEdges = layout.edges.filter((e) => e.kind === "union");
    const childEdges = layout.edges.filter((e) => e.kind === "child");
    expect(unionEdges).toHaveLength(1);
    expect(unionEdges[0]).toMatchObject({ source: "dad", target: "mom" });
    // Un lien par parent vers l'enfant (pas de tronc partagé ici).
    expect(childEdges).toHaveLength(2);
    expect(childEdges.map((e) => e.source).sort()).toEqual(["dad", "mom"]);
    expect(childEdges.every((e) => e.target === "kid")).toBe(true);
  });

  it("place les ascendants au-dessus (y plus petit) de leurs descendants", () => {
    const persons = [p("dad"), p("mom"), p("kid"), p("gp"), p("gm")];
    const relations = [
      union("u1", "dad", "mom"),
      parentChild("pc1", ["dad", "mom"], "kid"),
      parentChild("pc2", ["gp", "gm"], "dad"),
    ];
    const forest = buildGenealogyForest(persons, relations);
    const layout = layoutGenealogyWithDagre(forest);
    const byId = new Map(layout.nodes.map((n) => [n.id, n]));

    expect(byId.get("gp")!.y).toBeLessThan(byId.get("dad")!.y);
    expect(byId.get("dad")!.y).toBeLessThan(byId.get("kid")!.y);
  });

  it("gère une forêt vide sans erreur", () => {
    const layout = layoutGenealogyWithDagre([]);
    expect(layout.nodes).toEqual([]);
    expect(layout.edges).toEqual([]);
  });

  it("ne visite pas deux fois une famille atteinte par deux chemins (ancêtre partagé)", () => {
    // Deux enfants d'un même couple fondent chacun leur propre famille : leur
    // ascendant commun (gp/gm) ne doit apparaître qu'une fois.
    const persons = [p("gp"), p("gm"), p("dad"), p("aunt"), p("kid1"), p("kid2")];
    const relations = [
      parentChild("pc1", ["gp", "gm"], "dad"),
      parentChild("pc2", ["gp", "gm"], "aunt"),
      parentChild("pc3", ["dad"], "kid1"),
      parentChild("pc4", ["aunt"], "kid2"),
    ];
    const forest = buildGenealogyForest(persons, relations);
    const layout = layoutGenealogyWithDagre(forest);
    expect(layout.nodes.filter((n) => n.id === "gp")).toHaveLength(1);
    expect(layout.nodes.filter((n) => n.id === "gm")).toHaveLength(1);
  });
});
