import { describe, expect, it } from "vitest";
import { toRelativesTreeNodes } from "./relatives-tree-data";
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

describe("toRelativesTreeNodes", () => {
  it("relie parents/enfants/conjoints réciproquement pour chaque personne", () => {
    const persons = [p("dad", "MALE"), p("mom", "FEMALE"), p("kid")];
    const relations = [union("u1", "dad", "mom"), parentChild("pc1", ["dad", "mom"], "kid")];
    const forest = buildGenealogyForest(persons, relations);
    const { nodes, rootId } = toRelativesTreeNodes(forest);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    expect(byId.get("dad")!.spouses.map((r) => r.id)).toEqual(["mom"]);
    expect(byId.get("mom")!.spouses.map((r) => r.id)).toEqual(["dad"]);
    expect(byId.get("dad")!.children.map((r) => r.id)).toEqual(["kid"]);
    expect(byId.get("kid")!.parents.map((r) => r.id).sort()).toEqual(["dad", "mom"]);
    expect(rootId).toBeDefined();
  });

  it("détecte la fratrie via un parent partagé", () => {
    const persons = [p("dad"), p("mom"), p("kid1"), p("kid2")];
    const relations = [
      union("u1", "dad", "mom"),
      parentChild("pc1", ["dad", "mom"], "kid1"),
      parentChild("pc2", ["dad", "mom"], "kid2"),
    ];
    const forest = buildGenealogyForest(persons, relations);
    const { nodes } = toRelativesTreeNodes(forest);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    expect(byId.get("kid1")!.siblings.map((r) => r.id)).toEqual(["kid2"]);
    expect(byId.get("kid2")!.siblings.map((r) => r.id)).toEqual(["kid1"]);
  });

  it("inclut le pivot d'une ascendance affichée (elsewhere) comme nœud complet", () => {
    // dad fonde sa propre famille (adulte de "dad,spouse") et remonte vers
    // ses propres parents (gp/gm) : au sein de la famille gp/gm, dad
    // apparaît en "elsewhere" — son lien de filiation doit être présent.
    const persons = [p("gp"), p("gm"), p("dad"), p("spouse"), p("kid")];
    const relations = [
      parentChild("pc1", ["gp", "gm"], "dad"),
      union("u1", "dad", "spouse"),
      parentChild("pc2", ["dad", "spouse"], "kid"),
    ];
    const forest = buildGenealogyForest(persons, relations);
    const { nodes } = toRelativesTreeNodes(forest);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    expect(byId.get("dad")!.parents.map((r) => r.id).sort()).toEqual(["gm", "gp"]);
    expect(byId.get("gp")!.children.map((r) => r.id)).toEqual(["dad"]);
  });

  it("choisit une racine pour une forêt non vide, aucune pour une forêt vide", () => {
    const persons = [p("dad"), p("mom"), p("kid")];
    const relations = [union("u1", "dad", "mom"), parentChild("pc1", ["dad", "mom"], "kid")];
    const forest = buildGenealogyForest(persons, relations);
    expect(toRelativesTreeNodes(forest).rootId).toBeDefined();
    expect(toRelativesTreeNodes([]).rootId).toBeUndefined();
  });
});
