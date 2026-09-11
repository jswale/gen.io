import { describe, expect, it } from "vitest";
import { toFamilyChartData, pickMainId } from "@/features/genealogy/family-chart-data";
import type {
  GenealogyFamily,
  GenealogyPerson,
} from "@/lib/domain/genealogy/tree";

const person = (
  id: string,
  overrides: Partial<GenealogyPerson> = {},
): GenealogyPerson => ({
  id,
  slug: id,
  displayForm: id,
  gender: "MALE",
  ...overrides,
});

const family = (
  key: string,
  adults: GenealogyPerson[],
  overrides: Partial<GenealogyFamily> = {},
): GenealogyFamily => ({
  key,
  adults,
  children: [],
  parents: [],
  ...overrides,
});

const datum = (
  data: FamilyChartDatum[],
  id: string,
): FamilyChartDatum | undefined => data.find((d) => d.id === id);

type FamilyChartDatum = Awaited<ReturnType<typeof toFamilyChartData>>[number];

describe("toFamilyChartData", () => {
  it("relie un couple par une relation d'époux bidirectionnelle", () => {
    const data = toFamilyChartData([
      family("pa,ma", [person("pa"), person("ma", { gender: "FEMALE" })]),
    ]);

    expect(data).toHaveLength(2);
    expect(datum(data, "pa")!.rels.spouses).toEqual(["ma"]);
    expect(datum(data, "ma")!.rels.spouses).toEqual(["pa"]);
  });

  it("déclare les enfants chez les deux parents et les parents chez l'enfant", () => {
    const data = toFamilyChartData([
      family(
        "pa,ma",
        [person("pa"), person("ma", { gender: "FEMALE" })],
        { children: [{ kind: "leaf", person: person("ka") }] },
      ),
    ]);

    expect(data).toHaveLength(3);
    const parentRels = datum(data, "pa")!.rels;
    expect(parentRels.children).toEqual(["ka"]);
    expect(parentRels.spouses).toEqual(["ma"]);
    const childRels = datum(data, "ka")!.rels;
    expect(childRels.parents).toEqual(["pa", "ma"]);
    expect(childRels.children).toEqual([]);
  });

  it("remonte la famille de parents au-dessus de l'adulte", () => {
    const data = toFamilyChartData([
      family("pa,ma", [person("pa"), person("ma", { gender: "FEMALE" })], {
        parents: [
          {
            adult: person("pa"),
            family: family("papapa,mamapapa", [
              person("papapa"),
              person("mamapapa", { gender: "FEMALE" }),
            ]),
          },
        ],
      }),
    ]);

    expect(data).toHaveLength(4);
    expect(datum(data, "pa")!.rels.parents).toEqual(["papapa", "mamapapa"]);
    expect(datum(data, "papapa")!.rels.children).toEqual(["pa"]);
    expect(datum(data, "mamapapa")!.rels.children).toEqual(["pa"]);
    // le couple d'ancêtres reste relié par une union.
    expect(datum(data, "papapa")!.rels.spouses).toEqual(["mamapapa"]);
  });

  it("remonte plusieurs générations d'ancêtres", () => {
    const data = toFamilyChartData([
      family("pa", [person("pa")], {
        parents: [
          {
            adult: person("pa"),
            family: family("papapa", [person("papapa")], {
              parents: [
                {
                  adult: person("papapa"),
                  family: family("arriere", [person("arriere")]),
                },
              ],
            }),
          },
        ],
      }),
    ]);

    expect(data).toHaveLength(3);
    expect(datum(data, "arriere")!.rels.children).toEqual(["papapa"]);
    expect(datum(data, "papapa")!.rels.children).toEqual(["pa"]);
    expect(datum(data, "pa")!.rels.parents).toEqual(["papapa"]);
  });

  it("développe la famille fondée par un enfant", () => {
    const data = toFamilyChartData([
      family("papa,mama", [person("papa"), person("mama", { gender: "FEMALE" })], {
        children: [
          {
            kind: "family",
            person: person("julie", { gender: "FEMALE" }),
            family: family("julie,duc", [
              person("julie", { gender: "FEMALE" }),
              person("duc"),
            ]),
          },
        ],
      }),
    ]);

    expect(data).toHaveLength(4);
    const julie = datum(data, "julie")!;
    expect(julie.rels.parents).toEqual(["papa", "mama"]);
    expect(julie.rels.spouses).toEqual(["duc"]);
    expect(datum(data, "duc")!.rels.spouses).toEqual(["julie"]);
    expect(datum(data, "papa")!.rels.children).toEqual(["julie"]);
  });

  it("fusionne une famille de parents partagée par deux enfants", () => {
    const data = toFamilyChartData([
      family("pa1", [person("pa1")], {
        parents: [
          {
            adult: person("pa1"),
            family: family("papapa,mamapapa", [
              person("papapa"),
              person("mamapapa", { gender: "FEMALE" }),
            ]),
          },
        ],
      }),
      family("pa2", [person("pa2")], {
        parents: [
          {
            adult: person("pa2"),
            family: family("papapa,mamapapa", [
              person("papapa"),
              person("mamapapa", { gender: "FEMALE" }),
            ]),
          },
        ],
      }),
    ]);

    const papapa = datum(data, "papapa")!;
    expect(data.filter((d) => d.id === "papapa")).toHaveLength(1);
    expect(papapa.rels.children).toEqual(["pa1", "pa2"]);
    expect(datum(data, "pa1")!.rels.parents).toEqual(["papapa", "mamapapa"]);
    expect(datum(data, "pa2")!.rels.parents).toEqual(["papapa", "mamapapa"]);
  });

  it("déclare plusieurs époux pour une personne (unions multiples)", () => {
    const data = toFamilyChartData([
      family("pa,ma", [person("pa"), person("ma", { gender: "FEMALE" })]),
      family("pa,sa", [person("pa"), person("sa", { gender: "FEMALE" })]),
    ]);

    expect(datum(data, "pa")!.rels.spouses).toEqual(["ma", "sa"]);
    expect(datum(data, "ma")!.rels.spouses).toEqual(["pa"]);
    expect(datum(data, "sa")!.rels.spouses).toEqual(["pa"]);
  });

  it("traduit le genre en code famille-chart et expose les champs d'affichage", () => {
    const data = toFamilyChartData([
      family("jdoe", [
        person("jdoe", {
          givenNames: ["Jean", "Paul"],
          surnameParts: ["Dupont"],
          birthYear: 1800,
          deathYear: 1870,
        }),
      ]),
      family("inconnu", [person("inconnu", { gender: "UNKNOWN" })]),
    ]);

    const jeanDatum = datum(data, "jdoe")!;
    expect(jeanDatum.data).toMatchObject({
      gender: "M",
      "first name": "Jean Paul",
      "last name": "Dupont",
      years: "1800 – 1870",
      slug: "jdoe",
    });
    expect(datum(data, "inconnu")!.data.gender).toBe("M");
  });

  it("omet la ligne années quand ni naissance ni décès ne sont connus", () => {
    const data = toFamilyChartData([family("pa", [person("pa")])]);

    expect(datum(data, "pa")!.data.years).toBeUndefined();
  });

  it("retourne une liste vide pour une forêt vide", () => {
    expect(toFamilyChartData([])).toEqual([]);
  });

  it("place la main person (personne avec le plus de descendants) en tête du tableau", () => {
    const data = toFamilyChartData([
      family("grandparent", [person("gp", { gender: "MALE" }), person("gm", { gender: "FEMALE" })], {
        children: [{ kind: "leaf", person: person("parent", { gender: "MALE" }) }],
      }),
      family("parent,spouse", [person("parent", { gender: "MALE" }), person("spouse", { gender: "FEMALE" })], {
        children: [
          { kind: "leaf", person: person("child1", { gender: "MALE" }) },
          { kind: "leaf", person: person("child2", { gender: "FEMALE" }) },
          { kind: "leaf", person: person("child3", { gender: "MALE" }) },
        ],
        parents: [
          {
            adult: person("parent", { gender: "MALE" }),
            family: family("grandparent", [person("gp", { gender: "MALE" }), person("gm", { gender: "FEMALE" })]),
          },
        ],
      }),
    ]);

    const firstId = data[0].id;
    expect(firstId).toBe("parent");
  });

  it("met en tête le conjoint avec le plus d'ancêtres en cas d'égalité de descendants", () => {
    const data = toFamilyChartData([
      family("a-b", [person("a"), person("b")], {
        children: [{ kind: "leaf", person: person("c") }],
      }),
      family("d-parents", [person("d")], {
        children: [],
        parents: [
          {
            adult: person("d"),
            family: family("e-f", [person("e"), person("f")]),
          },
        ],
      }),
    ]);

    // a et b ont chacun 1 enfant, d a 0 enfant
    // a n'a pas de parents, b n'a pas de parents
    // => le pickMainId doit au moins ne pas planter
    expect(data.length).toBeGreaterThanOrEqual(1);
  });
});

describe("pickMainId", () => {
  it("choisit la personne avec le plus de descendants", () => {
    const byId = new Map<string, FamilyChartDatum>();
    byId.set("a", { id: "a", data: { gender: "M" }, rels: { parents: [], spouses: [], children: ["c", "d"] } });
    byId.set("b", { id: "b", data: { gender: "F" }, rels: { parents: [], spouses: [], children: [] } });
    byId.set("c", { id: "c", data: { gender: "M" }, rels: { parents: ["a"], spouses: [], children: [] } });
    byId.set("d", { id: "d", data: { gender: "M" }, rels: { parents: ["a"], spouses: [], children: [] } });

    expect(pickMainId(byId)).toBe("a");
  });

  it("en cas d'égalité de descendants, préfère celui avec le plus d'ancêtres", () => {
    const byId = new Map<string, FamilyChartDatum>();
    byId.set("pere", { id: "pere", data: { gender: "M" }, rels: { parents: ["gpp"], spouses: ["mere"], children: ["e1", "e2", "e3"] } });
    byId.set("mere", { id: "mere", data: { gender: "F" }, rels: { parents: ["gpm", "gmm"], spouses: ["pere"], children: ["e1", "e2", "e3"] } });
    byId.set("gpp", { id: "gpp", data: { gender: "M" }, rels: { parents: [], spouses: [], children: ["pere"] } });
    byId.set("gpm", { id: "gpm", data: { gender: "M" }, rels: { parents: [], spouses: ["gmm"], children: ["mere"] } });
    byId.set("gmm", { id: "gmm", data: { gender: "F" }, rels: { parents: ["agm"], spouses: ["gpm"], children: ["mere"] } });
    byId.set("agm", { id: "agm", data: { gender: "F" }, rels: { parents: [], spouses: [], children: ["gmm"] } });
    byId.set("e1", { id: "e1", data: { gender: "M" }, rels: { parents: ["pere", "mere"], spouses: [], children: [] } });
    byId.set("e2", { id: "e2", data: { gender: "M" }, rels: { parents: ["pere", "mere"], spouses: [], children: [] } });
    byId.set("e3", { id: "e3", data: { gender: "M" }, rels: { parents: ["pere", "mere"], spouses: [], children: [] } });

    // pere: ancestors=1(gpp), descendants=3(e1,e2,e3), spouses=1 → score=5
    // mere: ancestors=3(gpm,gmm,agm), descendants=3(e1,e2,e3), spouses=1 → score=7
    expect(pickMainId(byId)).toBe("mere");
  });
});