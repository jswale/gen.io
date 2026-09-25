import { describe, expect, it } from "vitest";
import { parseGedcom } from "./gedcom";
import { serializeCsvPersons, toGedcom, type ExportPerson } from "./serialize";

const SAMPLE = `0 HEAD
1 SOUR TEST
0 @I1@ INDI
1 NAME Jean /Martin/
1 BIRT
2 DATE 12 MAR 1800
2 PLAC Rouen, Normandie, France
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
    expect(jean.birthDate).toEqual({ year: 1800, month: 3, day: 12 });
    expect(jean.birthPlace).toBe("Rouen, Normandie, France");
    expect(jean.deathDate).toEqual({ year: 1855, month: 1, day: 5 });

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

  it("pars un événement personnalisé (EVEN/TYPE/DATE/NOTE)", () => {
    const gedcom = `0 HEAD
0 @I1@ INDI
1 NAME James Carter /SWALE/
1 BIRT
2 DATE 8 MAR 1884
2 PLAC Mount pleasant birtley ("Chester le Street") comté de durham (Angleterre)
1 EVEN
2 TYPE Naturalisation
2 DATE 16 NOV 1939
2 NOTE Reference : 13407-39
`;
    const parsed = parseGedcom(gedcom);
    const person = parsed.persons[0];
    expect(person.birthDate).toEqual({ year: 1884, month: 3, day: 8 });
    expect(person.birthPlace).toBe(
      'Mount pleasant birtley ("Chester le Street") comté de durham (Angleterre)',
    );
    expect(person.facts).toEqual([
      {
        type: "CUSTOM_EVENT",
        title: "Naturalisation",
        date: { year: 1939, month: 11, day: 16 },
        note: "Reference : 13407-39",
        citations: [],
      },
    ]);
  });

  it("pars les faits BURI/OCCU/RESI et MARR/DIV de famille", () => {
    const gedcom = `0 HEAD
0 @I1@ INDI
1 NAME Jean /Martin/
1 OCCU Agriculteur
1 BURI
2 PLAC Cimetière de Rouen
0 @I2@ INDI
1 NAME Marie /Durand/
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 MARR
2 DATE 3 JUN 1820
2 PLAC Rouen
1 DIV
2 DATE 1830
`;
    const parsed = parseGedcom(gedcom);
    const jean = parsed.persons[0];
    expect(jean.facts).toEqual([
      { type: "OCCUPATION", title: "Agriculteur", citations: [] },
      { type: "BURIAL", place: "Cimetière de Rouen", citations: [] },
    ]);
    const family = parsed.families[0];
    expect(family.facts).toEqual([
      { type: "MARRIAGE", date: { year: 1820, month: 6, day: 3 }, place: "Rouen", citations: [] },
      { type: "DIVORCE", date: { year: 1830 }, citations: [] },
    ]);
  });

  it("pars un événement personnalisé de famille (EVEN/TYPE, ex. Separation)", () => {
    const gedcom = `0 HEAD
0 @I1@ INDI
1 NAME Jean /Martin/
0 @I2@ INDI
1 NAME Marie /Durand/
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 EVEN
2 _UID D05E12D8-7A6A-4AF5-A83D-FED74FD99D37
2 RIN MH:FF16
2 TYPE Separation
`;
    const parsed = parseGedcom(gedcom);
    expect(parsed.families[0].facts).toEqual([
      { type: "CUSTOM_EVENT", title: "Separation", citations: [] },
    ]);
    expect(parsed.unhandled.find((u) => u.context === "FAM" && u.tag === "EVEN")).toBeUndefined();
  });

  it("pars les sources et les citations (SOUR/TITL/AUTH/PAGE/QUAY)", () => {
    const gedcom = `0 HEAD
0 @I1@ INDI
1 NAME Jean /Martin/
1 SOUR @S1@
2 PAGE Acte de naissance, vue 12
2 QUAY 3
0 @F1@ FAM
1 HUSB @I1@
1 SOUR @S1@
2 PAGE Registre paroissial
0 @S1@ SOUR
1 TITL Registre paroissial de Rouen
1 AUTH Archives départementales
1 TEXT Numérisation en ligne
`;
    const parsed = parseGedcom(gedcom);
    expect(parsed.sources).toEqual([
      {
        xref: "S1",
        title: "Registre paroissial de Rouen",
        author: "Archives départementales",
        text: "Numérisation en ligne",
      },
    ]);
    expect(parsed.persons[0].citations).toEqual([
      { sourceXref: "S1", page: "Acte de naissance, vue 12", quality: 3 },
    ]);
    expect(parsed.families[0].citations).toEqual([
      { sourceXref: "S1", page: "Registre paroissial" },
    ]);
    // Une fois gérées, les citations SOUR ne sont plus signalées comme non
    // gérées.
    expect(parsed.unhandled.find((u) => u.tag === "SOUR")).toBeUndefined();
  });

  it("signale les éléments non gérés (médias, enregistrements ignorés)", () => {
    const gedcom = `0 HEAD
0 @I1@ INDI
1 NAME Jean /Martin/
1 OBJE
2 FILE photo.jpg
0 @U1@ SUBM
`;
    const parsed = parseGedcom(gedcom);
    const byTag = (context: string, tag: string) =>
      parsed.unhandled.find((u) => u.context === context && u.tag === tag);
    expect(byTag("INDI", "OBJE")?.count).toBe(1);
    expect(byTag("0", "SUBM")?.count).toBe(1);
    // Les identifiants internes (RIN/_UID/_UPD) ne sont pas signalés : ils ne
    // portent aucune information généalogique.
    expect(parsed.unhandled.find((u) => u.tag === "RIN")).toBeUndefined();
  });

  it("pars les citations imbriquées dans un fait (SOUR sous BIRT/DEAT/MARR)", () => {
    const gedcom = `0 HEAD
0 @I1@ INDI
1 NAME Henry /Tudor/
1 BIRT
2 DATE 28 Jan 1457
2 PLAC Pembroke Castle
2 SOUR @S2@
3 PAGE Volume 10, page 827
3 QUAY 0
1 DEAT
2 DATE 21 Apr 1509
2 SOUR @S5@
3 PAGE 228
3 QUAY 3
0 @I2@ INDI
1 NAME Elizabeth /York/
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 MARR
2 DATE 18 Jan 1486
2 SOUR @S5@
3 PAGE 65
3 QUAY 2
0 @S2@ SOUR
1 TITL Source deux
0 @S5@ SOUR
1 TITL Source cinq
`;
    const parsed = parseGedcom(gedcom);
    const henry = parsed.persons[0];
    expect(henry.birthCitations).toEqual([
      { sourceXref: "S2", page: "Volume 10, page 827", quality: 0 },
    ]);
    expect(henry.deathCitations).toEqual([{ sourceXref: "S5", page: "228", quality: 3 }]);
    expect(parsed.families[0].facts[0].citations).toEqual([
      { sourceXref: "S5", page: "65", quality: 2 },
    ]);
    // Les citations imbriquées dans un fait ne doivent plus apparaître comme
    // non gérées (BIRT > SOUR, DEAT > SOUR, MARRIAGE > SOUR).
    expect(parsed.unhandled.find((u) => u.tag === "SOUR")).toBeUndefined();
  });

  it("pars CHR/RELI/WILL (personne) et ANUL/MARC (famille)", () => {
    const gedcom = `0 HEAD
0 @I1@ INDI
1 NAME Jean /Martin/
1 CHR
2 DATE 2 JAN 1800
1 RELI
2 NOTE Catholique
1 WILL
2 DATE 6 JUN 1850
0 @I2@ INDI
1 NAME Marie /Durand/
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 ANUL
2 DATE 1830
1 MARC
2 DATE 1810
`;
    const parsed = parseGedcom(gedcom);
    const jean = parsed.persons[0];
    expect(jean.facts).toEqual([
      { type: "BAPTISM", date: { year: 1800, month: 1, day: 2 }, citations: [] },
      { type: "RELIGION", note: "Catholique", citations: [] },
      { type: "WILL", date: { year: 1850, month: 6, day: 6 }, citations: [] },
    ]);
    expect(parsed.families[0].facts).toEqual([
      { type: "ANNULMENT", date: { year: 1830 }, citations: [] },
      { type: "MARRIAGE_CONTRACT", date: { year: 1810 }, citations: [] },
    ]);
    expect(parsed.unhandled).toHaveLength(0);
  });

  it("importe une note de premier niveau comme événement « Autre »", () => {
    const gedcom = `0 HEAD
0 @I1@ INDI
1 NAME Henry /Fitzroy/
1 NOTE Illegitimate
`;
    const parsed = parseGedcom(gedcom);
    expect(parsed.persons[0].facts).toEqual([
      { type: "OTHER", note: "Illegitimate", citations: [] },
    ]);
  });

  it("ne signale pas les identifiants internes CHAN/_PPEXCLUDE et les définitions de fait _EVENT_DEFN", () => {
    const gedcom = `0 HEAD
0 @I1@ INDI
1 NAME Jean /Martin/
1 CHAN
2 DATE 4 Jan 2026
3 TIME 12:58
1 _PPEXCLUDE
0 @F1@ FAM
1 CHAN
2 DATE 4 Jan 2026
0 _EVENT_DEFN Alt. Birth
1 TYPE I
1 TITL Alt. Birth
`;
    const parsed = parseGedcom(gedcom);
    expect(parsed.unhandled).toHaveLength(0);
  });

  it("pars AGE (mort et fait), CENS, BAPM, NATU", () => {
    const gedcom = `0 HEAD
0 @I1@ INDI
1 NAME Jean /Martin/
1 DEAT
2 DATE 23 JAN 2005
2 AGE 72
1 CENS
2 DATE 1841
2 PLAC Whixley, Yorkshire, England
1 BAPM
2 DATE 4 SEP 1642
2 PLAC Bingley, York, England
1 NATU
2 DATE 16 NOV 1939
2 PLAC France
`;
    const parsed = parseGedcom(gedcom);
    const jean = parsed.persons[0];
    expect(jean.deathAge).toBe("72");
    expect(jean.facts).toEqual([
      { type: "CENSUS", date: { year: 1841 }, place: "Whixley, Yorkshire, England", citations: [] },
      {
        type: "ADULT_BAPTISM",
        date: { year: 1642, month: 9, day: 4 },
        place: "Bingley, York, England",
        citations: [],
      },
      { type: "NATURALIZATION", date: { year: 1939, month: 11, day: 16 }, place: "France", citations: [] },
    ]);
    expect(parsed.unhandled).toHaveLength(0);
  });

  it("pars une adresse structurée (ADDR/ADR2) sous un fait", () => {
    const gedcom = `0 HEAD
0 @I1@ INDI
1 NAME Jean /Martin/
1 RESI
2 ADDR
3 ADR2 Harewood
3 CITY Leeds
`;
    const parsed = parseGedcom(gedcom);
    expect(parsed.persons[0].facts).toEqual([
      { type: "RESIDENCE", place: "Harewood, Leeds", citations: [] },
    ]);
    expect(parsed.unhandled).toHaveLength(0);
  });

  it("ignore les métadonnées de catalogage _TYPE/_MEDI d'un enregistrement SOUR", () => {
    const gedcom = `0 HEAD
0 @S1@ SOUR
1 TITL Recensement
1 _TYPE Collection
1 _MEDI 30042
`;
    const parsed = parseGedcom(gedcom);
    expect(parsed.sources).toEqual([{ xref: "S1", title: "Recensement" }]);
    expect(parsed.unhandled).toHaveLength(0);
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