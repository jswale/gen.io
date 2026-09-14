import { describe, expect, it } from "vitest";
// v3 : fork de `genealogy/tree.test.ts`, sur le fork `tree-v3.ts` — même
// suite non-régression (garantit que le seul changement volontaire du fork,
// voir `preferredRootId` dans tree-v3.ts, ne casse aucun des cas déjà
// couverts par le moteur existant), plus un test dédié au nouveau cas (fin
// de fichier).
import {
  buildGenealogyForest,
  type GenealogyFamily,
  type GenealogyPerson,
  type GenealogyRelation,
} from "./tree-v3";

const alice: GenealogyPerson = { id: "a", slug: "alice", displayForm: "Alice Martin", gender: "FEMALE" };
const bob: GenealogyPerson = { id: "b", slug: "bob", displayForm: "Bob Martin", gender: "MALE" };
const carol: GenealogyPerson = { id: "c", slug: "carol", displayForm: "Carol Martin", gender: "FEMALE" };
const dave: GenealogyPerson = { id: "d", slug: "dave", displayForm: "Dave Martin", gender: "MALE" };

function parentChild(
  id: string,
  parent: string,
  child: string,
  otherParent?: string,
): GenealogyRelation {
  return {
    id,
    type: "PARENT_CHILD",
    participations: [
      { personId: parent, role: "PARENT" },
      ...(otherParent ? [{ personId: otherParent, role: "PARENT" as const }] : []),
      { personId: child, role: "CHILD" },
    ],
  };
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

describe("buildGenealogyForest", () => {
  it("crée la famille et relie le couple à ses parents (père et mère) au-dessus", () => {
    const father: GenealogyPerson = { id: "f", slug: "father", displayForm: "Father", gender: "MALE" };
    const mother: GenealogyPerson = { id: "m", slug: "mother", displayForm: "Mother", gender: "FEMALE" };
    const root: GenealogyPerson = { id: "r", slug: "root", displayForm: "Root", gender: "UNKNOWN" };
    const grandPa: GenealogyPerson = { id: "gp", slug: "grand-pa", displayForm: "Grand Pa", gender: "MALE" };
    const grandMa: GenealogyPerson = { id: "gm", slug: "grand-ma", displayForm: "Grand Ma", gender: "FEMALE" };

    const forest = buildGenealogyForest(
      [father, mother, root, grandPa, grandMa],
      [
        parentChild("r1", "f", "r"),
        parentChild("r2", "m", "r"),
        parentChild("r3", "gp", "f"),
        parentChild("r4", "gm", "f"),
      ],
    );

    // une seule famille racine (le hub {father, mother})
    expect(forest).toHaveLength(1);
    const hub = forest[0];
    expect(hub.adults.map((p) => p.id)).toEqual(["f", "m"]);
    // l'enfant est conservé au-dessous
    expect(hub.children.map((c) => c.person.id)).toEqual(["r"]);
    // la famille du père est reliée au-dessus (ancêtre), avec son couple
    expect(hub.parents).toHaveLength(1);
    const fatherRef = hub.parents[0];
    expect(fatherRef.adult.id).toBe("f");
    expect(fatherRef.family.adults.map((p) => p.id)).toEqual(["gm", "gp"]);
  });

  it("relie chaque parent à sa propre famille de parents quand elle diffère", () => {
    const father: GenealogyPerson = { id: "f", slug: "father", displayForm: "Father", gender: "MALE" };
    const mother: GenealogyPerson = { id: "m", slug: "mother", displayForm: "Mother", gender: "FEMALE" };
    const root: GenealogyPerson = { id: "r", slug: "root", displayForm: "Root", gender: "UNKNOWN" };
    const grandPa: GenealogyPerson = { id: "gp", slug: "grand-pa", displayForm: "Grand Pa", gender: "MALE" };
    const grandMa: GenealogyPerson = { id: "gm", slug: "grand-ma", displayForm: "Grand Ma", gender: "FEMALE" };
    const papapa: GenealogyPerson = { id: "pp", slug: "papapa", displayForm: "Papapa", gender: "MALE" };
    const mamapapa: GenealogyPerson = { id: "mp", slug: "mamapapa", displayForm: "Mamapapa", gender: "FEMALE" };

    const forest = buildGenealogyForest(
      [father, mother, root, grandPa, grandMa, papapa, mamapapa],
      [
        parentChild("r1", "f", "r"),
        parentChild("r2", "m", "r"),
        parentChild("r3", "gp", "m"),
        parentChild("r4", "gm", "m"),
        parentChild("r5", "pp", "f"),
        parentChild("r6", "mp", "f"),
      ],
    );

    // un seul hub racine {father, mother}, et les parents des deux adultes
    expect(forest).toHaveLength(1);
    const hub = forest[0];
    expect(hub.parents).toHaveLength(2);
    expect(hub.parents.map((ref) => ref.adult.id).sort()).toEqual(["f", "m"]);
  });

  it("affiche une seule fois chaque personne", () => {
    const father: GenealogyPerson = { id: "f", slug: "father", displayForm: "Father", gender: "MALE" };
    const mother: GenealogyPerson = { id: "m", slug: "mother", displayForm: "Mother", gender: "FEMALE" };
    const root: GenealogyPerson = { id: "r", slug: "root", displayForm: "Root", gender: "UNKNOWN" };
    const grandPa: GenealogyPerson = { id: "gp", slug: "grand-pa", displayForm: "Grand Pa", gender: "MALE" };
    const grandMa: GenealogyPerson = { id: "gm", slug: "grand-ma", displayForm: "Grand Ma", gender: "FEMALE" };
    const papapa: GenealogyPerson = { id: "pp", slug: "papapa", displayForm: "Papapa", gender: "MALE" };
    const mamapapa: GenealogyPerson = { id: "mp", slug: "mamapapa", displayForm: "Mamapapa", gender: "FEMALE" };

    const forest = buildGenealogyForest(
      [father, mother, root, grandPa, grandMa, papapa, mamapapa],
      [
        parentChild("r1", "f", "r"),
        parentChild("r2", "m", "r"),
        parentChild("r3", "gp", "m"),
        parentChild("r4", "gm", "m"),
        parentChild("r5", "pp", "f"),
        parentChild("r6", "mp", "f"),
      ],
    );

    const occurrences = (id: string) => {
      let count = 0;
      const walk = (families: (typeof forest)[number][]) => {
        for (const family of families) {
          count += family.adults.filter((a) => a.id === id).length;
          for (const ref of family.parents) walk([ref.family]);
          for (const child of family.children) {
            if (child.kind === "leaf" && child.person.id === id) count += 1;
            if (child.kind === "family") walk([child.family]);
          }
        }
      };
      walk(forest);
      return count;
    };

    for (const id of ["f", "m", "r", "gp", "gm", "pp", "mp"]) {
      expect(occurrences(id)).toBe(1);
    }
  });

  it("conserve l'union sans enfant comme famille racine", () => {
    const forest = buildGenealogyForest([alice, bob], [union("u1", "a", "b")]);
    expect(forest).toHaveLength(1);
    expect(forest[0].adults.map((p) => p.id).sort()).toEqual(["a", "b"]);
    expect(forest[0].children).toEqual([]);
    expect(forest[0].parents).toEqual([]);
  });

  it("parents sans union (père et mère reliés séparément à l'enfant)", () => {
    const persons = [alice, bob, carol];
    const forest = buildGenealogyForest(persons, [
      parentChild("pc1", "a", "c"),
      parentChild("pc2", "b", "c"),
    ]);
    expect(forest).toHaveLength(1);
    expect(forest[0].adults.map((p) => p.id).sort()).toEqual(["a", "b"]);
    expect(forest[0].children.map((c) => c.person.id)).toEqual(["c"]);
  });

  it("regroupe les frères et sœurs dans la même famille", () => {
    const persons = [alice, bob, carol, dave];
    const forest = buildGenealogyForest(persons, [
      parentChild("pc1", "a", "c", "b"),
      parentChild("pc2", "a", "d", "b"),
    ]);
    expect(forest).toHaveLength(1);
    expect(forest[0].adults.map((p) => p.id).sort()).toEqual(["a", "b"]);
    expect(forest[0].children.map((c) => c.person.id).sort()).toEqual(["c", "d"]);
  });

  it("remonte les générations : les parents sont des ancêtres au-dessus du pivot", () => {
    const persons = [alice, bob, carol, dave];
    // c a pour parents a et b ; d est enfant de c
    const forest = buildGenealogyForest(persons, [
      parentChild("pc1", "a", "c", "b"),
      parentChild("pc2", "c", "d"),
    ]);
    expect(forest).toHaveLength(1);
    const pivot = forest[0];
    // pivot = la famille de l'enfant devenu parent (bloc central)
    expect(pivot.adults.map((p) => p.id)).toEqual(["c"]);
    // ses enfants au-dessous
    expect(pivot.children.map((g) => g.person.id)).toEqual(["d"]);
    // ses parents au-dessus
    expect(pivot.parents).toHaveLength(1);
    expect(pivot.parents[0].adult.id).toBe("c");
    expect(pivot.parents[0].family.adults.map((p) => p.id)).toEqual(["a", "b"]);
    // les ancêtres ne re-rendent pas leur enfant devenu adulte ailleurs (son
    // bloc n'est pas dupliqué) mais conservent une entrée "elsewhere" — sa
    // place dans la fratrie reste réservée pour la mise en page, même sans
    // frère ni sœur ici.
    expect(pivot.parents[0].family.children).toEqual([
      { kind: "elsewhere", person: expect.objectContaining({ id: "c" }) },
    ]);
  });

  it("crée une forêt : plusieurs familles sans parent commun", () => {
    const persons = [alice, bob, carol, dave];
    const forest = buildGenealogyForest(persons, [
      parentChild("pc1", "a", "b"),
      parentChild("pc2", "c", "d"),
    ]);
    expect(forest).toHaveLength(2);
  });

  it("ne crée pas de famille pour bob parent seul enfant d'alice", () => {
    const persons = [alice, bob];
    const forest = buildGenealogyForest(persons, [parentChild("pc1", "a", "b")]);
    expect(forest).toHaveLength(1);
    expect(forest[0].adults.map((p) => p.id)).toEqual(["a"]);
    expect(forest[0].children.map((c) => c.person.id)).toEqual(["b"]);
  });

  it("ne retourne rien sans relation", () => {
    expect(buildGenealogyForest([alice, bob], [])).toHaveLength(0);
  });

  it("ne crée pas de cycle sur un graphe mal formé", () => {
    const persons = [alice, bob];
    const forest = buildGenealogyForest(persons, [
      parentChild("pc1", "a", "b"),
      parentChild("pc2", "b", "a"),
    ]);
    expect(Array.isArray(forest)).toBe(true);
  });

  it("gère les demi-fratries comme familles distinctes", () => {
    const persons = [alice, bob, carol];
    const forest = buildGenealogyForest(persons, [
      parentChild("pc1", "a", "c"),
      parentChild("pc2", "b", "c"),
    ]);
    // alice et bob sont tous deux parents de carol → même famille (pas de
    // demi-fratrie sans relation UNION distincte)
    expect(forest).toHaveLength(1);
  });

  it("plusieurs générations d'ancêtres (grands-parents au-dessus des parents)", () => {
    const great = { id: "gg", slug: "gg", displayForm: "Great", gender: "MALE" };
    const parents = { id: "p", slug: "p", displayForm: "Parent", gender: "FEMALE" };
    const child = { id: "z", slug: "z", displayForm: "Child", gender: "UNKNOWN" };
    const forest = buildGenealogyForest([great, parents, child], [
      parentChild("pc1", "gg", "p"),
      parentChild("pc2", "p", "z"),
    ]);
    expect(forest).toHaveLength(1);
    const hub = forest[0];
    // la famille {parent} fonde la famille {child}
    expect(hub.children.map((c) => c.person.id)).toEqual(["z"]);
    expect(hub.parents).toHaveLength(1);
    const pRef = hub.parents[0];
    expect(pRef.adult.id).toBe("p");
    expect(pRef.family.adults.map((a) => a.id)).toEqual(["gg"]);
    // et l'ancêtre gg a son tour ses ancêtres
    expect(pRef.family.parents.map((r) => r.family.adults)).toEqual([]);
  });

  it("garde connectés deux enfants qui fondent chacun leur propre famille (pas d'arbres disjoints)", () => {
    // Reproduit le bug signalé sur un import GEDCOM réel : deux enfants
    // d'un même couple fondent chacun leur famille → sans le garde-fou de
    // placement, chacun devenait sa propre racine isolée, avec le couple
    // parent dupliqué au-dessus des deux, au lieu d'un seul arbre relié.
    const parent1: GenealogyPerson = { id: "p1", slug: "p1", displayForm: "Parent1", gender: "MALE" };
    const parent2: GenealogyPerson = { id: "p2", slug: "p2", displayForm: "Parent2", gender: "FEMALE" };
    const child1: GenealogyPerson = { id: "c1", slug: "c1", displayForm: "Child1", gender: "MALE" };
    const spouse1: GenealogyPerson = { id: "s1", slug: "s1", displayForm: "Spouse1", gender: "FEMALE" };
    const grandchild1: GenealogyPerson = { id: "gc1", slug: "gc1", displayForm: "Grandchild1", gender: "UNKNOWN" };
    const child2: GenealogyPerson = { id: "c2", slug: "c2", displayForm: "Child2", gender: "FEMALE" };
    const spouse2: GenealogyPerson = { id: "s2", slug: "s2", displayForm: "Spouse2", gender: "MALE" };
    const grandchild2: GenealogyPerson = { id: "gc2", slug: "gc2", displayForm: "Grandchild2", gender: "UNKNOWN" };

    const forest = buildGenealogyForest(
      [parent1, parent2, child1, spouse1, grandchild1, child2, spouse2, grandchild2],
      [
        parentChild("pc1", "p1", "c1", "p2"),
        parentChild("pc2", "p1", "c2", "p2"),
        parentChild("pc3", "c1", "gc1", "s1"),
        parentChild("pc4", "c2", "gc2", "s2"),
        union("u1", "c1", "s1"),
        union("u2", "c2", "s2"),
      ],
    );

    // Un seul arbre connecté, pas deux (ou trois, avec le couple parent
    // dupliqué en tant qu'ancêtre de chacun).
    expect(forest).toHaveLength(1);

    // Parcourt tout l'arbre (racines, ancêtres, enfants emboîtés) et compte
    // les occurrences de chaque personne / de chaque famille (par jeu
    // d'adultes) où qu'elles apparaissent.
    type Family = (typeof forest)[number];
    const allFamilies: Family[] = [];
    const walk = (families: Family[]) => {
      for (const family of families) {
        allFamilies.push(family);
        walk(family.parents.map((ref) => ref.family));
        walk(family.children.filter((c) => c.kind === "family").map((c) => c.family));
      }
    };
    walk(forest);

    const personOccurrences = (id: string) => {
      let count = 0;
      for (const family of allFamilies) {
        count += family.adults.filter((a) => a.id === id).length;
        count += family.children.filter(
          (c) => c.kind === "leaf" && c.person.id === id,
        ).length;
      }
      return count;
    };
    for (const id of ["p1", "p2", "c1", "s1", "gc1", "c2", "s2", "gc2"]) {
      expect(personOccurrences(id)).toBe(1);
    }

    const familyOccurrences = (adultIds: string[]) =>
      allFamilies.filter(
        (f) => f.adults.map((a) => a.id).sort().join() === [...adultIds].sort().join(),
      ).length;

    // Le couple parent n'est jamais dupliqué (une seule apparition, au-dessus
    // de l'une des deux familles fondées par ses enfants).
    expect(familyOccurrences(["p1", "p2"])).toBe(1);
    // Les deux familles fondées par les enfants sont bien connectées dans le
    // même arbre (l'une en racine, l'autre emboîtée sous le couple parent).
    expect(familyOccurrences(["c1", "s1"])).toBe(1);
    expect(familyOccurrences(["c2", "s2"])).toBe(1);
  });

  it("n'affiche qu'un seul conjoint à la fois pour une personne mariée deux fois", () => {
    const ginette: GenealogyPerson = { id: "g", slug: "g", displayForm: "Ginette", gender: "FEMALE" };
    const husband1: GenealogyPerson = { id: "h1", slug: "h1", displayForm: "Husband1", gender: "MALE" };
    const husband2: GenealogyPerson = { id: "h2", slug: "h2", displayForm: "Husband2", gender: "MALE" };
    const child1: GenealogyPerson = { id: "k1", slug: "k1", displayForm: "Kid1", gender: "UNKNOWN" };
    const child2: GenealogyPerson = { id: "k2", slug: "k2", displayForm: "Kid2", gender: "UNKNOWN" };

    const persons = [ginette, husband1, husband2, child1, child2];
    const relations = [
      union("u1", "g", "h1"),
      union("u2", "g", "h2"),
      parentChild("pc1", "g", "k1", "h1"),
      parentChild("pc2", "g", "k2", "h2"),
    ];

    // Par défaut (aucune préférence) : une seule union affichée, jamais les
    // deux ensemble — sans quoi le second mari se retrouverait en racine
    // isolée, disjointe du reste (bug signalé sur un cas réel).
    const byDefault = buildGenealogyForest(persons, relations);
    const familiesWithGinette = (forest: typeof byDefault) => {
      const found: GenealogyFamily[] = [];
      const walk = (fs: GenealogyFamily[]) => {
        for (const f of fs) {
          if (f.adults.some((a) => a.id === "g")) found.push(f);
          walk(f.parents.map((r) => r.family));
          walk(f.children.filter((c) => c.kind === "family").map((c) => c.family));
        }
      };
      walk(forest);
      return found;
    };
    expect(familiesWithGinette(byDefault)).toHaveLength(1);
    // Le conjoint non affiché est proposé comme alternative.
    expect(byDefault.spouseAlternatives["g"]).toHaveLength(1);
    const [defaultActiveHusband] = familiesWithGinette(byDefault)[0].adults
      .map((a) => a.id)
      .filter((id) => id !== "g");
    expect(byDefault.spouseAlternatives["g"]).toEqual(
      [defaultActiveHusband === "h1" ? "h2" : "h1"],
    );

    // Les enfants des DEUX unions restent affichés ensemble, quel que soit
    // le conjoint actif (demande utilisateur : ne jamais perdre d'enfants en
    // changeant de conjoint affiché).
    const childIdsOf = (family: GenealogyFamily) =>
      family.children
        .filter((c) => c.kind === "leaf" || c.kind === "family")
        .map((c) => c.person.id)
        .sort();
    expect(childIdsOf(familiesWithGinette(byDefault)[0])).toEqual(["k1", "k2"]);

    // Bascule explicite vers l'autre conjoint : le conjoint affiché change,
    // l'alternative proposée devient l'ancien conjoint actif, mais les
    // enfants restent identiques (les deux, toujours).
    const otherHusband = defaultActiveHusband === "h1" ? "h2" : "h1";
    const switched = buildGenealogyForest(persons, relations, {
      activeSpouseOf: { g: otherHusband },
    });
    expect(familiesWithGinette(switched)).toHaveLength(1);
    expect(
      familiesWithGinette(switched)[0].adults.map((a) => a.id),
    ).toContain(otherHusband);
    expect(switched.spouseAlternatives["g"]).toEqual([defaultActiveHusband]);
    expect(childIdsOf(familiesWithGinette(switched)[0])).toEqual(["k1", "k2"]);
  });

  it("regroupe tous les enfants d'un pivot marié plusieurs fois, quel que soit le conjoint affiché (Claire, Sample.ged)", () => {
    // Reproduit le cas d'exemple fourni : Claire a eu 3 conjoints (Jonathan,
    // Marco, Yannick) et un enfant avec chacun (William, Iliana, Julie). Les
    // captures d'écran attendues montrent les 3 enfants groupés sous Claire,
    // quel que soit le conjoint affiché à ses côtés.
    const claire: GenealogyPerson = { id: "claire", slug: "claire", displayForm: "Claire", gender: "FEMALE" };
    const jonathan: GenealogyPerson = { id: "jonathan", slug: "jonathan", displayForm: "Jonathan", gender: "MALE" };
    const marco: GenealogyPerson = { id: "marco", slug: "marco", displayForm: "Marco", gender: "MALE" };
    const yannick: GenealogyPerson = { id: "yannick", slug: "yannick", displayForm: "Yannick", gender: "MALE" };
    const william: GenealogyPerson = { id: "william", slug: "william", displayForm: "William", gender: "MALE" };
    const iliana: GenealogyPerson = { id: "iliana", slug: "iliana", displayForm: "Iliana", gender: "FEMALE" };
    const julie: GenealogyPerson = { id: "julie", slug: "julie", displayForm: "Julie", gender: "FEMALE" };

    const persons = [claire, jonathan, marco, yannick, william, iliana, julie];
    const relations = [
      union("u-jc", "jonathan", "claire"),
      union("u-mc", "marco", "claire"),
      union("u-yc", "yannick", "claire"),
      parentChild("pc-w", "jonathan", "william", "claire"),
      parentChild("pc-i", "marco", "iliana", "claire"),
      parentChild("pc-j", "yannick", "julie", "claire"),
    ];

    const findClaireFamily = (forest: GenealogyFamily[]): GenealogyFamily | undefined => {
      for (const family of forest) {
        if (family.adults.some((a) => a.id === "claire")) return family;
        const nested = findClaireFamily(family.children.filter((c) => c.kind === "family").map((c) => c.family));
        if (nested) return nested;
      }
      return undefined;
    };

    for (const activeSpouseId of ["jonathan", "marco", "yannick"]) {
      const forest = buildGenealogyForest(persons, relations, {
        activeSpouseOf: { claire: activeSpouseId },
      });
      const claireFamily = findClaireFamily(forest);
      expect(claireFamily).toBeDefined();
      expect(claireFamily!.adults.map((a) => a.id)).toContain(activeSpouseId);
      expect(claireFamily!.adults).toHaveLength(2);
      const childIds = claireFamily!.children
        .filter((c) => c.kind === "leaf" || c.kind === "family")
        .map((c) => c.person.id)
        .sort();
      expect(childIds).toEqual(["iliana", "julie", "william"]);
    }
  });

  describe("bascules d'affichage (parents / enfants / fratrie)", () => {
    const grandpa: GenealogyPerson = { id: "gp", slug: "gp", displayForm: "Grandpa", gender: "MALE" };
    const grandma: GenealogyPerson = { id: "gm", slug: "gm", displayForm: "Grandma", gender: "FEMALE" };
    const dad: GenealogyPerson = { id: "dad", slug: "dad", displayForm: "Dad", gender: "MALE" };
    const aunt: GenealogyPerson = { id: "aunt", slug: "aunt", displayForm: "Aunt", gender: "FEMALE" };
    const mom: GenealogyPerson = { id: "mom", slug: "mom", displayForm: "Mom", gender: "FEMALE" };
    const kid: GenealogyPerson = { id: "kid", slug: "kid", displayForm: "Kid", gender: "UNKNOWN" };

    const persons = [grandpa, grandma, dad, aunt, mom, kid];
    const relations = [
      parentChild("pc1", "gp", "dad", "gm"),
      parentChild("pc2", "gp", "aunt", "gm"),
      parentChild("pc3", "dad", "kid", "mom"),
    ];

    it("cache les ascendants d'un adulte avec hiddenParentsFor, sans toucher au reste", () => {
      const withoutToggle = buildGenealogyForest(persons, relations);
      const pivot = withoutToggle[0];
      expect(pivot.parents).toHaveLength(1); // ascendants de dad (gp/gm)

      const withToggle = buildGenealogyForest(persons, relations, {
        hiddenParentsFor: new Set(["dad"]),
      });
      expect(withToggle[0].parents).toHaveLength(0);
      // Les enfants restent inchangés.
      expect(withToggle[0].children.map((c) => c.person.id)).toEqual(["kid"]);
    });

    it("cache la fratrie d'une personne avec hiddenSiblingsFor, en gardant sa propre branche", () => {
      const forest = buildGenealogyForest(persons, relations, {
        hiddenSiblingsFor: new Set(["dad"]),
      });
      // dad est le pivot (fonde sa propre famille) : sa fratrie (aunt) est
      // dans les enfants de la famille ancêtre (gp/gm) au-dessus de lui.
      const ancestorFamily = forest[0].parents[0].family;
      expect(ancestorFamily.children.map((c) => c.person.id)).not.toContain("aunt");
    });

    it("cache la fratrie d'une personne fondant elle-même une famille, sans la laisser réapparaître comme arbre détaché", () => {
      // aunt (masquée par hiddenSiblingsFor) fonde sa propre famille avec un
      // conjoint et un enfant : si sa famille n'est jamais marquée "placée"
      // faute d'être rendue, elle échappe à la boucle des racines et
      // réapparaît comme un second arbre disjoint au lieu d'être invisible.
      const auntSpouse: GenealogyPerson = {
        id: "auntSpouse",
        slug: "auntspouse",
        displayForm: "AuntSpouse",
        gender: "MALE",
      };
      const cousin: GenealogyPerson = {
        id: "cousin",
        slug: "cousin",
        displayForm: "Cousin",
        gender: "UNKNOWN",
      };
      const extendedPersons = [...persons, auntSpouse, cousin];
      const extendedRelations = [
        ...relations,
        union("u-aunt", "aunt", "auntSpouse"),
        parentChild("pc-cousin", "aunt", "cousin", "auntSpouse"),
      ];

      const withoutToggle = buildGenealogyForest(extendedPersons, extendedRelations);
      expect(withoutToggle).toHaveLength(1);

      const withToggle = buildGenealogyForest(extendedPersons, extendedRelations, {
        hiddenSiblingsFor: new Set(["dad"]),
      });
      expect(withToggle).toHaveLength(1); // toujours un seul arbre, pas de racine détachée
      const ancestorFamily = withToggle[0].parents[0].family;
      expect(ancestorFamily.children.map((c) => c.person.id)).not.toContain("aunt");

      const visibleIds = new Set<string>();
      const collect = (families: GenealogyFamily[]) => {
        for (const family of families) {
          for (const adult of family.adults) visibleIds.add(adult.id);
          for (const child of family.children) {
            if (child.kind !== "elsewhere") visibleIds.add(child.person.id);
          }
          collect(family.parents.map((ref) => ref.family));
          collect(family.children.filter((c) => c.kind === "family").map((c) => c.family));
        }
      };
      collect(withToggle);
      expect(visibleIds.has("aunt")).toBe(false);
      expect(visibleIds.has("auntSpouse")).toBe(false);
      expect(visibleIds.has("cousin")).toBe(false);
    });

    it("expose un groupe de fratrie stable, indépendant de la bascule", () => {
      const forest = buildGenealogyForest(persons, relations);
      expect(forest.siblingGroups["dad"]).toEqual(["dad", "aunt"]);
      expect(forest.siblingGroups["aunt"]).toEqual(["dad", "aunt"]);
      // kid est enfant unique : pas de groupe de fratrie.
      expect(forest.siblingGroups["kid"]).toBeUndefined();

      const withToggle = buildGenealogyForest(persons, relations, {
        hiddenSiblingsFor: new Set(["dad"]),
      });
      // Le groupe reste le même, que la bascule soit active ou non.
      expect(withToggle.siblingGroups["dad"]).toEqual(["dad", "aunt"]);
    });
  });

  it("remonte plusieurs générations d'ancêtres (arrière-grands-parents)", () => {
    const gg = { id: "gg", slug: "gg", displayForm: "Gg", gender: "MALE" };
    const gp = { id: "g", slug: "g", displayForm: "Gp", gender: "FEMALE" };
    const p = { id: "p", slug: "p", displayForm: "Parent", gender: "MALE" };
    const z = { id: "z", slug: "z", displayForm: "Child", gender: "UNKNOWN" };
    // gg → g → p → z (4 générations)
    const forest = buildGenealogyForest([gg, gp, p, z], [
      parentChild("pc1", "gg", "g"),
      parentChild("pc2", "g", "p"),
      parentChild("pc3", "p", "z"),
    ]);
    expect(forest).toHaveLength(1);
    const pivot = forest[0];
    expect(pivot.adults.map((a) => a.id)).toEqual(["p"]);
    expect(pivot.children.map((c) => c.person.id)).toEqual(["z"]);
    const ancestor = pivot.parents[0];
    expect(ancestor.adult.id).toBe("p");
    expect(ancestor.family.adults.map((a) => a.id)).toEqual(["g"]);
    // l'arrière-grand-parent est remonté au-dessus de g
    expect(ancestor.family.parents).toHaveLength(1);
    expect(ancestor.family.parents[0].family.adults.map((a) => a.id)).toEqual(["gg"]);
  });

  // v3 : seule différence volontaire avec le moteur existant (voir
  // `preferredRootId` dans tree-v3.ts) — bug utilisateur, arbre réel
  // `arbre-importe-2` : Jonathan (pivot affiché) est l'enfant de Josette et
  // Patrick ; Josette a un frère, Sylvestre. Déplier les enfants de
  // Sylvestre (Christine + Maxime/Angélique, sans aucun rapport avec
  // Jonathan) faisait basculer la racine "naturelle" choisie par le moteur
  // (auparavant la famille de Jonathan lui-même, sans enfant fondé) vers la
  // toute nouvelle famille de Sylvestre — reconstruisant toute la forêt
  // autour de ce nouveau point d'ancrage : Georges/Jacqueline et
  // Robert/Josiane permutaient, et Jacky se retrouvait séparé de sa fratrie.
  it("v3 : le pivot affiché reste toujours la racine, même quand un oncle/une tante fonde une famille", () => {
    const jonathan: GenealogyPerson = { id: "jonathan", slug: "jonathan", displayForm: "Jonathan", gender: "MALE" };
    const anneKarine: GenealogyPerson = { id: "anneKarine", slug: "anne-karine", displayForm: "Anne-Karine", gender: "FEMALE" };
    const patrick: GenealogyPerson = { id: "patrick", slug: "patrick", displayForm: "Patrick", gender: "MALE" };
    const josette: GenealogyPerson = { id: "josette", slug: "josette", displayForm: "Josette", gender: "FEMALE" };
    const jacky: GenealogyPerson = { id: "jacky", slug: "jacky", displayForm: "Jacky", gender: "MALE" };
    const sylvestre: GenealogyPerson = { id: "sylvestre", slug: "sylvestre", displayForm: "Sylvestre", gender: "MALE" };
    const georges: GenealogyPerson = { id: "georges", slug: "georges", displayForm: "Georges", gender: "MALE" };
    const jacqueline: GenealogyPerson = { id: "jacqueline", slug: "jacqueline", displayForm: "Jacqueline", gender: "FEMALE" };
    const christine: GenealogyPerson = { id: "christine", slug: "christine", displayForm: "Christine", gender: "FEMALE" };
    const maxime: GenealogyPerson = { id: "maxime", slug: "maxime", displayForm: "Maxime", gender: "MALE" };

    const persons = [jonathan, anneKarine, patrick, josette, jacky, sylvestre, georges, jacqueline, christine, maxime];
    const baseRelations: GenealogyRelation[] = [
      union("u1", "jonathan", "anneKarine"),
      parentChild("pc1", "patrick", "jonathan", "josette"),
      parentChild("pc2", "georges", "josette", "jacqueline"),
      parentChild("pc3", "georges", "jacky", "jacqueline"),
      parentChild("pc4", "georges", "sylvestre", "jacqueline"),
    ];
    // Avant que Sylvestre ne fonde sa propre famille : la racine naturelle
    // (aucune famille "non-ancêtre" concurrente) est déjà celle de Jonathan.
    const before = buildGenealogyForest(persons, baseRelations, { preferredRootId: "jonathan" });
    expect(before).toHaveLength(1);
    expect(before[0]!.adults.map((a) => a.id).sort()).toEqual(["anneKarine", "jonathan"]);

    // Sylvestre fonde sa propre famille (Christine + Maxime) — sans aucun
    // rapport avec Jonathan. Sans `preferredRootId`, ceci suffit à faire
    // basculer la racine choisie par le moteur vers cette nouvelle famille.
    const afterRelations: GenealogyRelation[] = [
      ...baseRelations,
      union("u2", "sylvestre", "christine"),
      parentChild("pc5", "sylvestre", "maxime", "christine"),
    ];
    const afterWithoutPreference = buildGenealogyForest(persons, afterRelations);
    expect(afterWithoutPreference[0]!.adults.map((a) => a.id).sort()).not.toEqual([
      "anneKarine",
      "jonathan",
    ]);

    // Avec `preferredRootId`, la racine reste celle de Jonathan — stable,
    // quoi qu'il arrive du côté de Sylvestre.
    const after = buildGenealogyForest(persons, afterRelations, { preferredRootId: "jonathan" });
    expect(after).toHaveLength(1);
    expect(after[0]!.adults.map((a) => a.id).sort()).toEqual(["anneKarine", "jonathan"]);
  });

  // v3 : bug utilisateur, arbre réel `arbre-importe-2` — après avoir déplié
  // les descendants de Jacky (qui fonde sa propre famille, sans rapport avec
  // Jonathan) PUIS masqué les parents de Jonathan (hiddenParentsFor), la
  // famille de Patrick+Josette (parents de Jonathan) reste atteignable par un
  // AUTRE chemin (Josette → Georges/Jacqueline → Jacky, déjà déplié) : elle
  // n'est donc jamais orpheline. Jonathan, lui, avait déjà été forcé comme
  // racine séparée par `preferredRootId` avant que ce chemin ne soit
  // découvert — sans remontage, il restait bloqué comme second arbre
  // disjoint (ou, pire, silencieusement supprimé de la fratrie). La forêt
  // doit toujours rester connexe.
  it("v3 : masquer les parents du pivot après avoir déplié un oncle ne fragmente jamais la forêt", () => {
    const jonathan: GenealogyPerson = { id: "jonathan", slug: "jonathan", displayForm: "Jonathan", gender: "MALE" };
    const anneKarine: GenealogyPerson = { id: "anneKarine", slug: "anne-karine", displayForm: "Anne-Karine", gender: "FEMALE" };
    const patrick: GenealogyPerson = { id: "patrick", slug: "patrick", displayForm: "Patrick", gender: "MALE" };
    const josette: GenealogyPerson = { id: "josette", slug: "josette", displayForm: "Josette", gender: "FEMALE" };
    const jacky: GenealogyPerson = { id: "jacky", slug: "jacky", displayForm: "Jacky", gender: "MALE" };
    const viviane: GenealogyPerson = { id: "viviane", slug: "viviane", displayForm: "Viviane", gender: "FEMALE" };
    const xavier: GenealogyPerson = { id: "xavier", slug: "xavier", displayForm: "Xavier", gender: "MALE" };
    const georges: GenealogyPerson = { id: "georges", slug: "georges", displayForm: "Georges", gender: "MALE" };
    const jacqueline: GenealogyPerson = { id: "jacqueline", slug: "jacqueline", displayForm: "Jacqueline", gender: "FEMALE" };

    const persons = [
      jonathan,
      anneKarine,
      patrick,
      josette,
      jacky,
      viviane,
      xavier,
      georges,
      jacqueline,
    ];
    const relations: GenealogyRelation[] = [
      union("u1", "jonathan", "anneKarine"),
      parentChild("pc1", "patrick", "jonathan", "josette"),
      parentChild("pc2", "georges", "josette", "jacqueline"),
      parentChild("pc3", "georges", "jacky", "jacqueline"),
      union("u2", "jacky", "viviane"),
      parentChild("pc4", "jacky", "xavier", "viviane"),
    ];

    const forest = buildGenealogyForest(persons, relations, {
      preferredRootId: "jonathan",
      hiddenParentsFor: new Set(["jonathan"]),
    });

    // Une seule forêt : Jonathan n'est jamais une seconde racine détachée.
    expect(forest).toHaveLength(1);

    const allPersonIds = new Set<string>();
    const collect = (families: GenealogyFamily[]) => {
      for (const family of families) {
        for (const adult of family.adults) allPersonIds.add(adult.id);
        for (const child of family.children) allPersonIds.add(child.person.id);
        collect(family.parents.map((ref) => ref.family));
        collect(family.children.filter((c) => c.kind === "family").map((c) => c.family));
      }
    };
    collect(forest);
    // Jonathan reste bien présent dans la forêt (pas silencieusement
    // supprimé par `pruneLeaves`), simplement sans lien affiché vers ses
    // parents.
    expect(allPersonIds.has("jonathan")).toBe(true);
    expect(allPersonIds.has("anneKarine")).toBe(true);
  });

  // v3 : variante du bug ci-dessus — masquer AUSSI les parents de Jacky (en
  // plus de ceux de Jonathan) coupe le seul chemin qui aurait permis à
  // `childrenOf` de remonter la famille de Jonathan à l'intérieur de celle
  // de Jacky (voir le test précédent) : Georges/Jacqueline ne sont alors
  // atteignables par AUCUN chemin non masqué, et la famille de Jacky, une
  // fois choisie comme racine par la boucle générique, ne se reconnecte
  // jamais à celle de Jonathan — deux arbres réellement disjoints, l'un et
  // l'autre pourtant de la même lignée (juste masquée des deux côtés à la
  // fois). Comme pour la tante/cousin de `hiddenSiblingsFor` plus haut, une
  // branche ainsi coupée de toutes parts doit rester invisible plutôt que
  // réapparaître comme une seconde racine détachée.
  it("v3 : masquer les parents du pivot ET ceux d'un oncle ne fait jamais apparaître deux arbres", () => {
    const jonathan: GenealogyPerson = { id: "jonathan", slug: "jonathan", displayForm: "Jonathan", gender: "MALE" };
    const anneKarine: GenealogyPerson = { id: "anneKarine", slug: "anne-karine", displayForm: "Anne-Karine", gender: "FEMALE" };
    const patrick: GenealogyPerson = { id: "patrick", slug: "patrick", displayForm: "Patrick", gender: "MALE" };
    const josette: GenealogyPerson = { id: "josette", slug: "josette", displayForm: "Josette", gender: "FEMALE" };
    const jacky: GenealogyPerson = { id: "jacky", slug: "jacky", displayForm: "Jacky", gender: "MALE" };
    const viviane: GenealogyPerson = { id: "viviane", slug: "viviane", displayForm: "Viviane", gender: "FEMALE" };
    const xavier: GenealogyPerson = { id: "xavier", slug: "xavier", displayForm: "Xavier", gender: "MALE" };
    const georges: GenealogyPerson = { id: "georges", slug: "georges", displayForm: "Georges", gender: "MALE" };
    const jacqueline: GenealogyPerson = { id: "jacqueline", slug: "jacqueline", displayForm: "Jacqueline", gender: "FEMALE" };

    const persons = [
      jonathan,
      anneKarine,
      patrick,
      josette,
      jacky,
      viviane,
      xavier,
      georges,
      jacqueline,
    ];
    const relations: GenealogyRelation[] = [
      union("u1", "jonathan", "anneKarine"),
      parentChild("pc1", "patrick", "jonathan", "josette"),
      parentChild("pc2", "georges", "josette", "jacqueline"),
      parentChild("pc3", "georges", "jacky", "jacqueline"),
      union("u2", "jacky", "viviane"),
      parentChild("pc4", "jacky", "xavier", "viviane"),
    ];

    const forest = buildGenealogyForest(persons, relations, {
      preferredRootId: "jonathan",
      hiddenParentsFor: new Set(["jonathan", "jacky"]),
    });

    // Une seule forêt (celle de Jonathan) : la famille de Jacky, coupée de
    // toutes parts, ne doit pas réapparaître comme un second arbre détaché.
    expect(forest).toHaveLength(1);
    expect(forest[0]!.adults.map((a) => a.id).sort()).toEqual(["anneKarine", "jonathan"]);

    const allPersonIds = new Set<string>();
    const collect = (families: GenealogyFamily[]) => {
      for (const family of families) {
        for (const adult of family.adults) allPersonIds.add(adult.id);
        for (const child of family.children) allPersonIds.add(child.person.id);
        collect(family.parents.map((ref) => ref.family));
        collect(family.children.filter((c) => c.kind === "family").map((c) => c.family));
      }
    };
    collect(forest);
    expect(allPersonIds.has("jonathan")).toBe(true);
    expect(allPersonIds.has("anneKarine")).toBe(true);
    // La branche de Jacky, entièrement coupée, reste invisible.
    expect(allPersonIds.has("jacky")).toBe(false);
    expect(allPersonIds.has("georges")).toBe(false);
  });

  // v3 : `parentsToggleHasEffect` — le bouton « Masquer/Afficher les
  // parents » ne doit être proposé qu'aux personnes dont la bascule change
  // réellement quelque chose. Georges/Jacqueline (parents de Josette ET de
  // Jacky) ne sont attachés qu'UNE fois, via celui des deux dont le chemin a
  // été construit en premier (Josette, atteinte depuis le pivot Jonathan) :
  // basculer le lien de Jacky n'a donc aucun effet tant que celui de Josette
  // reste inchangé.
  it("v3 : parentsToggleHasEffect exclut un enfant dont le lien ascendant est éclipsé par celui d'un frère/sœur", () => {
    const jonathan: GenealogyPerson = { id: "jonathan", slug: "jonathan", displayForm: "Jonathan", gender: "MALE" };
    const anneKarine: GenealogyPerson = { id: "anneKarine", slug: "anne-karine", displayForm: "Anne-Karine", gender: "FEMALE" };
    const patrick: GenealogyPerson = { id: "patrick", slug: "patrick", displayForm: "Patrick", gender: "MALE" };
    const josette: GenealogyPerson = { id: "josette", slug: "josette", displayForm: "Josette", gender: "FEMALE" };
    const jacky: GenealogyPerson = { id: "jacky", slug: "jacky", displayForm: "Jacky", gender: "MALE" };
    const viviane: GenealogyPerson = { id: "viviane", slug: "viviane", displayForm: "Viviane", gender: "FEMALE" };
    const xavier: GenealogyPerson = { id: "xavier", slug: "xavier", displayForm: "Xavier", gender: "MALE" };
    const georges: GenealogyPerson = { id: "georges", slug: "georges", displayForm: "Georges", gender: "MALE" };
    const jacqueline: GenealogyPerson = { id: "jacqueline", slug: "jacqueline", displayForm: "Jacqueline", gender: "FEMALE" };

    const persons = [
      jonathan,
      anneKarine,
      patrick,
      josette,
      jacky,
      viviane,
      xavier,
      georges,
      jacqueline,
    ];
    const relations: GenealogyRelation[] = [
      union("u1", "jonathan", "anneKarine"),
      parentChild("pc1", "patrick", "jonathan", "josette"),
      parentChild("pc2", "georges", "josette", "jacqueline"),
      parentChild("pc3", "georges", "jacky", "jacqueline"),
      union("u2", "jacky", "viviane"),
      parentChild("pc4", "jacky", "xavier", "viviane"),
    ];

    const forest = buildGenealogyForest(persons, relations, { preferredRootId: "jonathan" });

    // Josette : son lien vers Georges/Jacqueline est bien celui affiché
    // (atteint depuis le pivot Jonathan en premier) — la bascule a un effet.
    expect(forest.hasParents.has("josette")).toBe(true);
    expect(forest.parentsToggleHasEffect.has("josette")).toBe(true);

    // Jacky : même famille ascendante (Georges/Jacqueline), déjà attachée
    // via Josette — son propre bouton n'aurait aucun effet.
    expect(forest.hasParents.has("jacky")).toBe(true);
    expect(forest.parentsToggleHasEffect.has("jacky")).toBe(false);
  });
});