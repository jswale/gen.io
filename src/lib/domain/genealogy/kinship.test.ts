import { describe, expect, it } from "vitest";
import { computeKinshipLabel, type ParentChildEdge, type SpousePair } from "./kinship";

// Famille de test (racine : « moi ») :
//
//   gp ─┬─ gm                    bp ─┬─ bm   (parents de l'épouse)
//       ├── pere ─┬─ mere             ├── epouse ═ moi
//       │         └── moi             └── bsoeur ═ bsoeurMari
//       └── oncle ═ tanteAlliance
//             └── cousin ═ cousinEpouse
const edges: ParentChildEdge[] = [
  { parentId: "gp", childId: "pere" },
  { parentId: "gm", childId: "pere" },
  { parentId: "gp", childId: "oncle" },
  { parentId: "gm", childId: "oncle" },
  { parentId: "pere", childId: "moi" },
  { parentId: "mere", childId: "moi" },
  { parentId: "oncle", childId: "cousin" },
  { parentId: "bp", childId: "epouse" },
  { parentId: "bm", childId: "epouse" },
  { parentId: "bp", childId: "bsoeur" },
  { parentId: "bm", childId: "bsoeur" },
  { parentId: "pere", childId: "soeur" },
  { parentId: "mere", childId: "soeur" },
];

const spousePairs: SpousePair[] = [
  ["pere", "mere"],
  ["moi", "epouse"],
  ["oncle", "tanteAlliance"],
  ["cousin", "cousinEpouse"],
  ["bsoeur", "bsoeurMari"],
  ["soeur", "soeurMari"],
];

const genders: Record<string, string> = {
  moi: "MALE",
  pere: "MALE",
  mere: "FEMALE",
  oncle: "MALE",
  tanteAlliance: "FEMALE",
  cousin: "MALE",
  cousinEpouse: "FEMALE",
  epouse: "FEMALE",
  bp: "MALE",
  bm: "FEMALE",
  bsoeur: "FEMALE",
  bsoeurMari: "MALE",
  soeur: "FEMALE",
  soeurMari: "MALE",
};

const names: Record<string, string> = {
  oncle: "Guy Lechevallier",
  cousin: "Paul Lechevallier",
};

function label(targetPersonId: string, withAlliances = true): string | null {
  return computeKinshipLabel({
    rootPersonId: "moi",
    targetPersonId,
    edges,
    genderOf: (id) => genders[id],
    ...(withAlliances ? { spousePairs, nameOf: (id: string) => names[id] } : {}),
  });
}

describe("computeKinshipLabel — liens de sang", () => {
  it("nomme les liens directs et collatéraux", () => {
    expect(label("pere")).toBe("Votre père");
    expect(label("oncle")).toBe("Votre oncle");
    expect(label("cousin")).toBe("Cousin germain");
  });

  it("préfère le lien de sang à un lien par alliance", () => {
    // La mère est aussi l'épouse du père : on garde « Votre mère ».
    expect(label("mere")).toBe("Votre mère");
  });
});

describe("computeKinshipLabel — liens par alliance", () => {
  it("sans couples fournis, une alliance reste sans libellé", () => {
    expect(label("tanteAlliance", false)).toBeNull();
  });

  it("nomme le conjoint de la personne source", () => {
    expect(label("epouse")).toBe("Votre épouse");
  });

  it("nomme la belle-famille de la personne source", () => {
    expect(label("bm")).toBe("Votre belle-mère");
    expect(label("bp")).toBe("Votre beau-père");
    expect(label("bsoeur")).toBe("Votre belle-sœur");
  });

  it("nomme le conjoint d'un frère ou d'une sœur", () => {
    expect(label("soeurMari")).toBe("Votre beau-frère");
  });

  it("nomme le conjoint d'un parent par le sang en citant ce parent", () => {
    expect(label("tanteAlliance")).toBe("Épouse de Guy Lechevallier, votre oncle");
    expect(label("cousinEpouse")).toBe("Épouse de Paul Lechevallier, cousin germain");
  });

  it("sans nom disponible, s'en tient au lien du conjoint", () => {
    expect(
      computeKinshipLabel({
        rootPersonId: "moi",
        targetPersonId: "tanteAlliance",
        edges,
        genderOf: (id) => genders[id],
        spousePairs,
      }),
    ).toBe("Épouse de votre oncle");
  });

  it("ne relie pas une personne sans aucun lien connu", () => {
    expect(label("inconnu")).toBeNull();
    // Conjoint d'un membre de la belle-famille : trop éloigné, pas de libellé.
    expect(label("bsoeurMari")).toBeNull();
  });
});
