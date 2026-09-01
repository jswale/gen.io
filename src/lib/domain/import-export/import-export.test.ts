import { describe, expect, it } from "vitest";
import { parseGedcom } from "./gedcom";
import { serializeCsvPersons, toGedcom, type ExportPerson } from "./serialize";

const SAMPLE = `0 HEAD
1 SOUR TEST
0 @I1@ INDI
1 NAME Jean /Martin/
1 BIRT
2 DATE 12 MAR 1800
1 DEAT
2 DATE 5 JAN 1855
0 @I2@ INDI
1 NAME Marie Jeanne /Durand/
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
0 @I3@ INDI
1 NAME Paul /Martin/
1 FAMC @F1@
`;

describe("parseGedcom", () => {
  it("pars les personnes, leurs noms et leurs dates", () => {
    const parsed = parseGedcom(SAMPLE);
    expect(parsed.persons).toHaveLength(3);

    const jean = parsed.persons[0];
    expect(jean.givenNames).toEqual(["Jean"]);
    expect(jean.surnameParts).toEqual(["Martin"]);
    expect(jean.birthYear).toBe(1800);
    expect(jean.deathYear).toBe(1855);

    const marie = parsed.persons[1];
    expect(marie.givenNames).toEqual(["Marie", "Jeanne"]);
    expect(marie.surnameParts).toEqual(["Durand"]);
  });

  it("pars les familles et les liens", () => {
    const parsed = parseGedcom(SAMPLE);
    const family = parsed.families[0];
    expect(family.husband).toBe("I1");
    expect(family.wife).toBe("I2");
    expect(family.children).toEqual(["I3"]);

    const paul = parsed.persons[2];
    expect(paul.familyChild).toBe("F1");
    expect(paul.familySpouses).toEqual([]);
  });

  it("ignore les lignes mal formées", () => {
    const parsed = parseGedcom("not a gedcom\n0 HEAD\n1 X Y");
    expect(parsed.persons).toHaveLength(0);
  });
});

describe("export", () => {
  const persons: ExportPerson[] = [
    {
      id: "p1",
      slug: "jean-martin",
      givenNames: ["Jean"],
      surnameParts: ["Martin"],
      displayForm: "Jean Martin",
      birthYear: 1800,
      deathYear: 1855,
      treeIds: ["t1"],
    },
    {
      id: "p2",
      slug: "marie-durand",
      givenNames: ["Marie", "Jeanne"],
      surnameParts: ["Durand"],
      displayForm: "Marie Jeanne Durand",
      treeIds: ["t1"],
    },
  ];

  it("sérialise les personnes en CSV", () => {
    const csv = serializeCsvPersons(persons);
    expect(csv).toContain("id,slug,givenNames,surnameParts,displayForm,birthYear,deathYear");
    expect(csv).toContain("jean-martin,Jean,Martin,Jean Martin,1800,1855");
  });

  it("échappe les virgules et guillemets dans le CSV", () => {
    const csv = serializeCsvPersons([
      {
        id: "p",
        slug: "x",
        givenNames: ["A,B"],
        surnameParts: [`"C"`],
        displayForm: "A,B \"C\"",
        treeIds: [],
      },
    ]);
    expect(csv).toContain('"A,B"');
    expect(csv).toContain('"""C"""');
  });

  it("génère du GEDCOM avec avertissement pour noms incomplets", () => {
    const { content, warnings } = toGedcom({
      trees: [{ id: "t1", name: "Famille", slug: "famille" }],
      persons: [{ ...persons[0], surnameParts: [] }],
    });
    expect(content).toContain("0 @Pp1@ INDI");
    expect(content).toContain("1 NAME Jean ");
    expect(warnings.length).toBeGreaterThan(0);
  });
});