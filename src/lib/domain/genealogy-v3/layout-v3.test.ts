// v3 : fork de `genealogy/layout.test.ts`, sur le fork `layout-v3.ts` — même
// suite non-régression (garantit que le seul changement volontaire du fork,
// voir `familyCoupleGap` dans layout-v3.ts, ne casse aucun des cas déjà
// couverts par le moteur existant), plus un test dédié au nouveau cas (fin
// de fichier).
import { describe, expect, it } from "vitest";
import {
  NODE_HEIGHT,
  NODE_WIDTH,
  UNION_LINE_HEIGHT_FRACTION,
  layoutGenealogy,
} from "@/lib/domain/genealogy-v3/layout-v3";
import {
  buildGenealogyForest,
  type GenealogyFamily,
  type GenealogyPerson,
  type GenealogyRelation,
} from "@/lib/domain/genealogy-v3/tree-v3";

const person = (
  id: string,
  gender: string = "MALE",
): GenealogyPerson => ({
  id,
  slug: id,
  displayForm: id,
  gender,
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

describe("layoutGenealogy", () => {
  it("crée un nœud par personne avec une position", () => {
    const layout = layoutGenealogy([
      family("pa,ma", [person("pa"), person("ma")]),
    ]);

    expect(layout.nodes).toHaveLength(2);
    const pa = layout.nodes.find((node) => node.id === "pa");
    const ma = layout.nodes.find((node) => node.id === "ma");
    expect(pa).toBeDefined();
    expect(ma).toBeDefined();
    // Les deux époux sont sur la même rangée, l'un à côté de l'autre.
    expect(pa!.y).toBe(ma!.y);
    expect(ma!.x).toBeGreaterThan(pa!.x + NODE_WIDTH);
  });

  it("relie les époux par une arête d'union", () => {
    const layout = layoutGenealogy([
      family("pa,ma", [person("pa"), person("ma")]),
    ]);

    expect(layout.edges).toContainEqual({
      id: "union:pa:ma",
      source: "pa",
      target: "ma",
      kind: "union",
    });
  });

  it("positionne les enfants sous le couple et les relie par un tronc partagé", () => {
    const layout = layoutGenealogy([
      family("pa,ma", [person("pa"), person("ma")], {
        children: [
          { kind: "leaf", person: person("ka") },
          { kind: "leaf", person: person("za") },
        ],
      }),
    ]);

    expect(layout.nodes).toHaveLength(4);
    const pa = layout.nodes.find((node) => node.id === "pa")!;
    const ka = layout.nodes.find((node) => node.id === "ka")!;
    expect(ka.y).toBeGreaterThan(pa.y + NODE_HEIGHT);
    // Un seul lien par enfant (pas un par adulte) : la famille entière fait
    // office de source, ancrée sur le tronc partagé.
    const childEdges = layout.edges.filter((edge) => edge.kind === "child");
    expect(childEdges).toHaveLength(2);
    expect(layout.edges).toContainEqual(
      expect.objectContaining({ id: "child:pa,ma:ka", target: "ka", kind: "child" }),
    );
    expect(layout.edges).toContainEqual(
      expect.objectContaining({ id: "child:pa,ma:za", target: "za", kind: "child" }),
    );
    // Les deux enfants partagent le même tronc (même abscisse, même palier).
    const kaEdge = layout.edges.find((edge) => edge.id === "child:pa,ma:ka")!;
    const zaEdge = layout.edges.find((edge) => edge.id === "child:pa,ma:za")!;
    expect(kaEdge.trunk).toEqual(zaEdge.trunk);
    // Couple entier affiché (deux adultes) : le tronc peut remonter jusqu'au
    // niveau du lien d'union, cette abscisse tombant dans l'espace ENTRE
    // les deux cartes (jamais sur une carte elle-même, toujours opaque).
    expect(kaEdge.trunk!.bottomY).toBe(pa.y + NODE_HEIGHT * UNION_LINE_HEIGHT_FRACTION);
  });

  it("empile la famille des parents de chaque adulte au-dessus de son bloc", () => {
    const layout = layoutGenealogy([
      family("pa,ma", [person("pa"), person("ma")], {
        parents: [
          {
            adult: person("pa"),
            family: family("papapa,mamapapa", [
              person("papapa"),
              person("mamapapa"),
            ]),
          },
        ],
      }),
    ]);

    expect(layout.nodes).toHaveLength(4);
    const papapa = layout.nodes.find((node) => node.id === "papapa")!;
    const mamapapa = layout.nodes.find((node) => node.id === "mamapapa")!;
    const pa = layout.nodes.find((node) => node.id === "pa")!;
    const ma = layout.nodes.find((node) => node.id === "ma")!;
    const ancestorCoupleCenter =
      (papapa.x + NODE_WIDTH / 2 + mamapapa.x + NODE_WIDTH / 2) / 2;
    // Seule ascendance affichée (celle de pa) : elle est centrée sur le
    // couple entier pa+ma (pas seulement sur le bloc de pa), pour aligner
    // exactement le bloc ascendant sur le bloc pa,ma tel que réellement
    // rendu plus bas.
    const pivotCoupleCenter = (pa.x + NODE_WIDTH / 2 + ma.x + NODE_WIDTH / 2) / 2;
    expect(ancestorCoupleCenter).toBe(pivotCoupleCenter);
    expect(papapa.y).toBeLessThan(pa.y);
    expect(layout.edges).toContainEqual(
      expect.objectContaining({
        id: "child:papapa,mamapapa:pa",
        target: "pa",
        kind: "child",
      }),
    );
  });

  it("ne fait pas se chevaucher les colonnes des deux familles de parents", () => {
    const layout = layoutGenealogy([
      family("pa,ma", [person("pa"), person("ma")], {
        parents: [
          {
            adult: person("pa"),
            family: family("papapa,mamapapa", [
              person("papapa"),
              person("mamapapa"),
            ]),
          },
          {
            adult: person("ma"),
            family: family("grand-pa,grand-ma", [
              person("grand-pa"),
              person("grand-ma"),
            ]),
          },
        ],
      }),
    ]);

    const colPapaRight = Math.max(
      ...["papapa", "mamapapa"].map(
        (id) => layout.nodes.find((n) => n.id === id)!.x + NODE_WIDTH,
      ),
    );
    const colMamaLeft = Math.min(
      ...["grand-pa", "grand-ma"].map(
        (id) => layout.nodes.find((n) => n.id === id)!.x,
      ),
    );
    expect(colMamaLeft).toBeGreaterThan(colPapaRight);
  });

  it("écarte le couple pour éviter le chevauchement des boîtes d'ajout de parent des deux conjoints", () => {
    // Bug utilisateur : deux personnes d'un couple sans aucun parent connu,
    // ouvrant chacune leurs boîtes « Ajouter le père »/« Ajouter la mère »
    // (`addParentsFor`), se chevauchaient — l'écart par défaut entre deux
    // époux (`COUPLE_GAP`) est bien plus étroit que deux fois la largeur des
    // deux boîtes côte à côte. Même mécanisme que le test précédent (deux
    // familles de parents réelles), pour une ascendance "virtuelle".
    const withoutAddParents = layoutGenealogy([
      family("pa,ma", [person("pa"), person("ma")]),
    ]);
    const withAddParents = layoutGenealogy(
      [family("pa,ma", [person("pa"), person("ma")])],
      new Set(["pa", "ma"]),
    );
    const gapWithout =
      withoutAddParents.nodes.find((n) => n.id === "ma")!.x -
      withoutAddParents.nodes.find((n) => n.id === "pa")!.x;
    const gapWith =
      withAddParents.nodes.find((n) => n.id === "ma")!.x -
      withAddParents.nodes.find((n) => n.id === "pa")!.x;
    expect(gapWith).toBeGreaterThan(gapWithout);
    // L'écart doit être assez grand pour que les deux rangées de boîtes
    // (212px chacune) ne se chevauchent pas.
    expect(gapWith).toBeGreaterThanOrEqual(212);
  });

  it("écarte deux familles ascendantes voisines quand les boîtes d'ajout de leur adulte extérieur se chevaucheraient", () => {
    // Bug utilisateur : les parents de Jonathan (Laurence, Gérard) et ceux
    // de Claire (Patrick, Josette) s'écartaient déjà correctement l'un de
    // l'autre (vraies familles), mais Gérard et Patrick, sans aucun parent
    // connu, ouvraient chacun leurs boîtes d'ajout — bien plus larges
    // (`ADD_PARENTS_ROW_WIDTH`, 212px) qu'un simple bloc personne (100px) —
    // qui se chevauchaient malgré l'écart correct entre les blocs eux-mêmes.
    const layout = layoutGenealogy(
      [
        family("jonathan,claire", [person("jonathan"), person("claire")], {
          parents: [
            {
              adult: person("jonathan"),
              family: family("laurence,gerard", [person("laurence"), person("gerard")]),
            },
            {
              adult: person("claire"),
              family: family("patrick,josette", [person("patrick"), person("josette")]),
            },
          ],
        }),
      ],
      new Set(["gerard", "patrick"]),
    );

    const centerOf = (id: string) => layout.nodes.find((n) => n.id === id)!.x + NODE_WIDTH / 2;
    const distance = Math.abs(centerOf("gerard") - centerOf("patrick"));
    // Deux rangées de boîtes de largeur `ADD_PARENTS_ROW_WIDTH` (212px),
    // centrées chacune sur son adulte, ne se chevauchent que si l'écart
    // entre leurs centres est inférieur à cette largeur.
    expect(distance).toBeGreaterThanOrEqual(212);
  });

  it("ne fait pas chevaucher les boîtes d'ajout de parent d'un conjoint avec une vraie famille ascendante voisine", () => {
    // Bug utilisateur (Nicolas Louvet / Marguerite Gay) : Nicolas a des
    // parents connus (Nicolas père, Jeanne Simon), eux-mêmes sans aucun
    // parent connu — leurs propres boîtes d'ajout sont ouvertes, en plus des
    // celles de Marguerite (le conjoint de Nicolas, sans parent connu non
    // plus). Deux angles morts distincts pouvaient faire chevaucher les
    // boîtes de Marguerite avec la génération de Nicolas père/Jeanne Simon :
    // (1) l'écart entre Nicolas et Marguerite ne tenait pas compte du débord
    // des boîtes d'ajout de la famille ascendante de Nicolas (`familyCoupleGap`) ;
    // (2) une seule vraie ascendance (celle de Nicolas) était centrée sur le
    // milieu du COUPLE ENTIER plutôt que sur le bloc de Nicolas, alors que ce
    // milieu se décale vers Marguerite dès que le couple est élargi pour
    // loger ses boîtes (`hasSingleAncestry`).
    const nicolasJr = person("nicolasJr");
    const marguerite = person("marguerite", "FEMALE");
    const layout = layoutGenealogy(
      [
        family("nicolasJr,marguerite", [nicolasJr, marguerite], {
          parents: [
            {
              adult: nicolasJr,
              family: family("nicolasSr,jeanne", [
                person("nicolasSr"),
                person("jeanne", "FEMALE"),
              ]),
            },
          ],
        }),
      ],
      new Set(["nicolasSr", "jeanne", "marguerite"]),
    );

    const marg = layout.nodes.find((n) => n.id === "marguerite")!;
    const jeanne = layout.nodes.find((n) => n.id === "jeanne")!;
    const ADD_PARENTS_ROW_WIDTH = NODE_WIDTH * 2 + 12;
    const margBoxLeft = marg.x + NODE_WIDTH / 2 - ADD_PARENTS_ROW_WIDTH / 2;
    const margBoxRight = marg.x + NODE_WIDTH / 2 + ADD_PARENTS_ROW_WIDTH / 2;
    const overlapsJeanne = margBoxLeft < jeanne.x + NODE_WIDTH && margBoxRight > jeanne.x;
    expect(overlapsJeanne).toBe(false);
  });

  it("ancre un enfant fondateur sur son propre bloc (pas le centre du couple) quand son conjoint a des boîtes d'ajout ouvertes", () => {
    // Bug utilisateur (Etienne Denis / Eustache Becu) : Anne Becu est
    // l'enfant unique d'Eustache+Marie, mariée à Etienne Denis (sans parent
    // connu). Une famille emboîtée (`kind: "family"`) était jusqu'ici centrée
    // sur le milieu géométrique du COUPLE qu'elle forme (Anne+Etienne), pas
    // sur le bloc du FONDATEUR (Anne, l'enfant de sang d'Eustache+Marie) —
    // dès qu'Etienne ouvre ses boîtes d'ajout (couple élargi de façon
    // asymétrique), ce milieu géométrique se décale loin d'Anne, entraînant
    // Etienne (et ses boîtes) à chevaucher la génération d'Eustache/Marie,
    // affichée juste au-dessus par la famille englobante.
    const eustache = person("eustache");
    const marie = person("marie", "FEMALE");
    const anne = person("anne", "FEMALE");
    const etienne = person("etienne");
    const layout = layoutGenealogy(
      [
        family("eustache,marie", [eustache, marie], {
          children: [
            {
              kind: "family",
              person: anne,
              family: family("anne,etienne", [anne, etienne]),
            },
          ],
        }),
      ],
      new Set(["etienne"]),
    );

    const eustacheNode = layout.nodes.find((n) => n.id === "eustache")!;
    const etienneNode = layout.nodes.find((n) => n.id === "etienne")!;
    const ADD_PARENTS_ROW_WIDTH = NODE_WIDTH * 2 + 12;
    const boxLeft = etienneNode.x + NODE_WIDTH / 2 - ADD_PARENTS_ROW_WIDTH / 2;
    const boxRight = etienneNode.x + NODE_WIDTH / 2 + ADD_PARENTS_ROW_WIDTH / 2;
    const overlapsEustache =
      boxLeft < eustacheNode.x + NODE_WIDTH && boxRight > eustacheNode.x;
    expect(overlapsEustache).toBe(false);
  });

  it("ancre toujours le fondateur seul de son groupe, même avec un frère ou une sœur à côté", () => {
    const eustache = person("eustache");
    const marie = person("marie", "FEMALE");
    const anne = person("anne", "FEMALE");
    const etienne = person("etienne");
    const frere = person("frere");
    const layout = layoutGenealogy(
      [
        family("eustache,marie", [eustache, marie], {
          children: [
            { kind: "leaf", person: frere },
            {
              kind: "family",
              person: anne,
              family: family("anne,etienne", [anne, etienne]),
            },
          ],
        }),
      ],
      new Set(["etienne"]),
    );

    const eustacheNode = layout.nodes.find((n) => n.id === "eustache")!;
    const etienneNode = layout.nodes.find((n) => n.id === "etienne")!;
    const anneNode = layout.nodes.find((n) => n.id === "anne")!;
    const frereNode = layout.nodes.find((n) => n.id === "frere")!;
    const ADD_PARENTS_ROW_WIDTH = NODE_WIDTH * 2 + 12;
    const boxLeft = etienneNode.x + NODE_WIDTH / 2 - ADD_PARENTS_ROW_WIDTH / 2;
    const boxRight = etienneNode.x + NODE_WIDTH / 2 + ADD_PARENTS_ROW_WIDTH / 2;
    const overlapsEustache =
      boxLeft < eustacheNode.x + NODE_WIDTH && boxRight > eustacheNode.x;
    expect(overlapsEustache).toBe(false);
    expect(anneNode.x).toBeGreaterThan(frereNode.x + NODE_WIDTH);
  });

  it("garde les enfants sans descendance affichée proches du centre du couple, même quand un frère/sœur a un large sous-arbre", () => {
    // Bug utilisateur (Jules/Albert/Emile/Alexandre Lechevallier) : Alexandre
    // fonde sa propre famille et affiche sa descendance (sous-arbre large),
    // alors que ses frères Jules/Albert/Emile n'affichent aucune descendance
    // (simples feuilles). L'ancien algorithme centrait toute la fratrie comme
    // UN SEUL bloc symétrique sous le couple parent : la largeur du
    // sous-arbre d'Alexandre entraînait alors Jules/Albert/Emile loin du
    // centre, alors que rien ne les oblige à s'éloigner eux-mêmes. Attendu :
    // les frères sans descendance affichée restent centrés sous le couple, et
    // seul le sous-arbre large d'Alexandre déborde vers l'extérieur.
    const jeanPierre = person("jeanPierre");
    const virginie = person("virginie", "FEMALE");
    const jules = person("jules");
    const albert = person("albert");
    const emile = person("emile");
    const alexandre = person("alexandre");
    const celina = person("celina", "FEMALE");
    const petitFils = person("petitFils");

    const layout = layoutGenealogy([
      family("jp,virginie", [jeanPierre, virginie], {
        children: [
          { kind: "leaf", person: jules },
          { kind: "leaf", person: albert },
          { kind: "leaf", person: emile },
          {
            kind: "family",
            person: alexandre,
            family: family("alexandre,celina", [alexandre, celina], {
              children: [{ kind: "leaf", person: petitFils }],
            }),
          },
        ],
      }),
    ]);

    const jp = layout.nodes.find((n) => n.id === "jeanPierre")!;
    const virginieNode = layout.nodes.find((n) => n.id === "virginie")!;
    const parentCenter = (jp.x + virginieNode.x) / 2 + NODE_WIDTH / 2;

    const julesNode = layout.nodes.find((n) => n.id === "jules")!;
    const albertNode = layout.nodes.find((n) => n.id === "albert")!;
    const emileNode = layout.nodes.find((n) => n.id === "emile")!;
    const alexandreNode = layout.nodes.find((n) => n.id === "alexandre")!;

    const simpleCenter =
      (julesNode.x + albertNode.x + emileNode.x) / 3 + NODE_WIDTH / 2;

    expect(Math.abs(simpleCenter - parentCenter)).toBeLessThan(NODE_WIDTH);
    expect(Math.abs(alexandreNode.x - parentCenter)).toBeGreaterThan(
      Math.abs(simpleCenter - parentCenter),
    );
  });

  it("ne fait pas chevaucher les boîtes d'ajout de parent d'un conjoint avec le père de son mari, quand celui-ci a lui-même une sœur", () => {
    // Bug utilisateur (Catherine Lemoyne / Joachim Leconte) : Catherine,
    // épouse de Jean Grégoire Leconte et sans parent connu (boîtes d'ajout
    // ouvertes), voit ses boîtes chevaucher Joachim Leconte — le PÈRE de Jean
    // Grégoire, affiché comme ascendant. Contrairement au cas Etienne
    // Denis/Eustache Becu déjà couvert, ce chevauchement n'apparaît QUE
    // lorsque Jean Grégoire a lui-même une sœur (Marie) dans la fratrie de
    // Joachim/Marguerite : `orderAdults` retourne alors le couple Jean
    // Grégoire/Catherine pour que Jean Grégoire fasse face à sa sœur,
    // plaçant Catherine du côté extérieur — exposant son débord vers
    // l'ascendant. La fratrie de l'ascendant (ici Marie, un enfant
    // "elsewhere" avec réservation asymétrique) ne doit jamais servir de
    // référence de centrage à la place d'un vrai enfant simple.
    const jeanGregoire = person("jeanGregoire");
    const catherine = person("catherine", "FEMALE");
    const marieJeanne = person("marieJeanne", "FEMALE");
    const gregoireFrancois = person("gregoireFrancois");
    const joachim = person("joachim");
    const marguerite = person("marguerite", "FEMALE");
    const marieLeconte = person("marieLeconte", "FEMALE");
    const rose = person("rose", "FEMALE");
    const pierre = person("pierre");

    const layout = layoutGenealogy(
      [
        family("rose,pierre", [rose, pierre], {
          parents: [
            {
              adult: rose,
              family: family("jeanGregoire,catherine", [jeanGregoire, catherine], {
                children: [
                  { kind: "leaf", person: marieJeanne },
                  { kind: "elsewhere", person: rose },
                  { kind: "leaf", person: gregoireFrancois },
                ],
                parents: [
                  {
                    adult: jeanGregoire,
                    family: family("joachim,marguerite", [joachim, marguerite], {
                      children: [
                        { kind: "leaf", person: marieLeconte },
                        { kind: "elsewhere", person: jeanGregoire },
                      ],
                    }),
                  },
                ],
              }),
            },
          ],
        }),
      ],
      new Set(["catherine"]),
    );

    const catherineNode = layout.nodes.find((n) => n.id === "catherine")!;
    const joachimNode = layout.nodes.find((n) => n.id === "joachim")!;
    const margueriteNode = layout.nodes.find((n) => n.id === "marguerite")!;
    const marieLeconteNode = layout.nodes.find((n) => n.id === "marieLeconte")!;
    const ADD_PARENTS_ROW_WIDTH = NODE_WIDTH * 2 + 12;
    const boxLeft = catherineNode.x + NODE_WIDTH / 2 - ADD_PARENTS_ROW_WIDTH / 2;
    const boxRight = catherineNode.x + NODE_WIDTH / 2 + ADD_PARENTS_ROW_WIDTH / 2;
    for (const node of [joachimNode, margueriteNode, marieLeconteNode]) {
      const overlaps = boxLeft < node.x + NODE_WIDTH && boxRight > node.x;
      expect(overlaps).toBe(false);
    }
  });

  it("décale le palier d'un tronc plutôt que de le laisser se confondre avec celui d'une famille voisine indépendante", () => {
    // Bug utilisateur (arbre de base, Patrick/Josette) : le tronc reliant
    // Georges/Jacqueline à leurs enfants (Jacky, Josette, Sylvestre — la
    // fratrie ascendante de Josette) et le tronc reliant Robert/Josiane à
    // Patrick (rendu "elsewhere" dans leur famille, puisqu'il est le pivot
    // qui a fait remonter cette ascendance) atterrissent, par construction,
    // au même palier horizontal (même génération, même formule) — alors que
    // ces deux troncs n'ont AUCUN rapport de parenté entre eux. Comme
    // Patrick est assis juste à côté de Josette, le tronc vers Patrick
    // traverse largement la zone de la fratrie de Josette, et les deux
    // segments se chevauchent, se confondant en une seule ligne à l'écran.
    const patrick = person("patrick");
    const josette = person("josette", "FEMALE");
    const jonathan = person("jonathan");
    const georges = person("georges");
    const jacqueline = person("jacqueline", "FEMALE");
    const jacky = person("jacky");
    const sylvestre = person("sylvestre");
    const robert = person("robert");
    const josiane = person("josiane", "FEMALE");
    const francoise = person("francoise", "FEMALE");

    const layout = layoutGenealogy([
      family("patrick,josette", [patrick, josette], {
        children: [{ kind: "leaf", person: jonathan }],
        parents: [
          {
            adult: josette,
            family: family("georges,jacqueline", [georges, jacqueline], {
              children: [
                { kind: "leaf", person: jacky },
                { kind: "elsewhere", person: josette },
                { kind: "leaf", person: sylvestre },
              ],
            }),
          },
          {
            adult: patrick,
            family: family("robert,josiane", [robert, josiane], {
              children: [
                { kind: "elsewhere", person: patrick },
                { kind: "leaf", person: francoise },
              ],
            }),
          },
        ],
      }),
    ]);

    // Reproduit le tracé du tronc (voir `childTrunkEdge`/`roundedTrunkPath`) :
    // un segment horizontal de `trunk.x` à l'abscisse de l'enfant, à la
    // hauteur `trunk.busY`.
    const segments = layout.edges
      .filter((e) => e.kind === "child" && e.trunk && e.familyKey)
      .map((e) => {
        const targetCenter = layout.nodes.find((n) => n.id === e.target)!.x + NODE_WIDTH / 2;
        return {
          familyKey: e.familyKey!,
          busY: e.trunk!.busY,
          x1: Math.min(e.trunk!.x, targetCenter),
          x2: Math.max(e.trunk!.x, targetCenter),
        };
      });

    let collision = false;
    for (let i = 0; i < segments.length; i += 1) {
      for (let j = i + 1; j < segments.length; j += 1) {
        const a = segments[i];
        const b = segments[j];
        if (a.familyKey === b.familyKey) continue;
        if (a.busY !== b.busY) continue;
        if (a.x1 < b.x2 && b.x1 < a.x2) collision = true;
      }
    }
    expect(collision).toBe(false);
  });

  it("décale le conjoint sans parent connu quand ses boîtes d'ajout chevauchent les grands-parents de son épouse", () => {
    // Bug utilisateur (Pierre Guillon / Catherine Lemoyne) : Pierre, sans
    // parent connu (boîtes d'ajout ouvertes), est marié à Rose. Rose a pour
    // parents Jean Grégoire Leconte et Catherine Lemoyne, TOUS DEUX avec leur
    // propre ascendance réelle (Michel Jean Thomas Lemoyne/Jeanne pour
    // Catherine, Joachim/Marguerite pour Jean Grégoire — ce dernier avec une
    // sœur, Marie Leconte). Cette ascendance combinée rend la famille de Rose
    // bien plus large qu'un simple couple, mais l'estimation analytique de
    // cette largeur (`familyCoupleGap`/`childCenterOffset`) reste
    // insuffisante dans ce cas précis — les boîtes de Pierre chevauchaient
    // Jean Grégoire malgré les correctifs apportés à ces deux fonctions.
    // Filet de sécurité final : `resolveAddParentsOverlaps` vérifie le
    // résultat réel et décale Pierre (et Rose, pour ne pas séparer le couple)
    // si besoin.
    const rose = person("rose", "FEMALE");
    const pierre = person("pierre");
    const jeanGregoire = person("jeanGregoire");
    const catherine = person("catherine", "FEMALE");
    const michel = person("michel");
    const jeanne = person("jeanne", "FEMALE");
    const joachim = person("joachim");
    const marguerite = person("marguerite", "FEMALE");
    const marieLeconte = person("marieLeconte", "FEMALE");
    const marieJeanne = person("marieJeanne", "FEMALE");
    const gregoireFrancois = person("gregoireFrancois");

    const layout = layoutGenealogy(
      [
        family("rose,pierre", [rose, pierre], {
          parents: [
            {
              adult: rose,
              family: family("jeanGregoire,catherine", [jeanGregoire, catherine], {
                children: [
                  { kind: "leaf", person: marieJeanne },
                  { kind: "elsewhere", person: rose },
                  { kind: "leaf", person: gregoireFrancois },
                ],
                parents: [
                  { adult: catherine, family: family("michel,jeanne", [michel, jeanne]) },
                  {
                    adult: jeanGregoire,
                    family: family("joachim,marguerite", [joachim, marguerite], {
                      children: [
                        { kind: "leaf", person: marieLeconte },
                        { kind: "elsewhere", person: jeanGregoire },
                      ],
                    }),
                  },
                ],
              }),
            },
          ],
        }),
      ],
      new Set(["pierre"]),
    );

    const byId = new Map(layout.nodes.map((n) => [n.id, n]));
    const pierreNode = byId.get("pierre")!;
    const ADD_PARENTS_ROW_WIDTH = NODE_WIDTH * 2 + 12;
    const boxLeft = pierreNode.x + NODE_WIDTH / 2 - ADD_PARENTS_ROW_WIDTH / 2;
    const boxRight = pierreNode.x + NODE_WIDTH / 2 + ADD_PARENTS_ROW_WIDTH / 2;

    for (const id of ["jeanGregoire", "catherine", "michel", "jeanne", "joachim", "marguerite"]) {
      const node = byId.get(id)!;
      if (node.y !== pierreNode.y - 220) continue;
      const overlaps = boxLeft < node.x + NODE_WIDTH && boxRight > node.x;
      expect(overlaps).toBe(false);
    }
  });

  it("remonte les arrière-grands-parents au-dessus des grands-parents", () => {
    const layout = layoutGenealogy([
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

    expect(layout.nodes).toHaveLength(3);
    const arriere = layout.nodes.find((node) => node.id === "arriere")!;
    const papapa = layout.nodes.find((node) => node.id === "papapa")!;
    expect(arriere.y).toBeLessThan(papapa.y);
    const edge = layout.edges.find((e) => e.id === "child:arriere:papapa")!;
    expect(edge).toMatchObject({ target: "papapa", kind: "child" });
    // Le tronc doit être ancré aux positions réelles (déjà décalées) des
    // blocs, pas à leurs coordonnées locales d'avant décalage : régression
    // du bug où `shift` ne répercutait le déplacement que sur les nœuds,
    // laissant le tronc d'un lien à deux générations ou plus détaché de ses
    // blocs (rendu quasi invisible, coincé sur une autre paire de rangées).
    expect(edge.trunk!.x).toBe(arriere.x + NODE_WIDTH / 2);
    expect(edge.trunk!.bottomY).toBe(arriere.y + NODE_HEIGHT);
    expect(edge.trunk!.busY).toBeGreaterThan(edge.trunk!.bottomY);
    expect(edge.trunk!.busY).toBeLessThan(papapa.y);
  });

  it("développe la famille fondée par un enfant sous le couple", () => {
    const layout = layoutGenealogy([
      family("papa,mama", [person("papa"), person("mama")], {
        children: [
          {
            kind: "family",
            person: person("julie"),
            family: family("julie,duc", [person("julie"), person("duc")]),
          },
        ],
      }),
    ]);

    expect(layout.nodes).toHaveLength(4);
    const julie = layout.nodes.find((node) => node.id === "julie")!;
    const papa = layout.nodes.find((node) => node.id === "papa")!;
    expect(julie.y).toBeGreaterThan(papa.y + NODE_HEIGHT);
    expect(layout.edges).toContainEqual(
      expect.objectContaining({
        id: "child:papa,mama:julie",
        target: "julie",
        kind: "child",
      }),
    );
    expect(layout.edges).toContainEqual({
      id: "union:julie:duc",
      source: "julie",
      target: "duc",
      kind: "union",
    });
  });

  it("ne place chaque personne qu'une seule fois, même famille de parents partagée", () => {
    // papapa/mamapapa ont deux enfants qui fondent chacun une famille.
    const layout = layoutGenealogy([
      family("pa1", [person("pa1")], {
        parents: [
          {
            adult: person("pa1"),
            family: family("papapa,mamapapa", [
              person("papapa"),
              person("mamapapa"),
            ]),
          },
        ],
      }),
      family("pa2,pmaa2", [person("pa2"), person("pmaa2")], {
        parents: [
          {
            adult: person("pa2"),
            family: family("papapa,mamapapa", [
              person("papapa"),
              person("mamapapa"),
            ]),
          },
        ],
      }),
    ]);

    const ids = layout.nodes.map((node) => node.id);
    expect(ids.filter((id) => id === "papapa")).toHaveLength(1);
    expect(ids.filter((id) => id === "mamapapa")).toHaveLength(1);
    expect(layout.edges.filter((edge) => edge.id === "union:papapa:mamapapa")).toHaveLength(1);
  });

  it("sépare deux familles de premier niveau côte à côte", () => {
    const layout = layoutGenealogy([
      family("p1", [person("p1")]),
      family("p2", [person("p2")]),
    ]);

    const p1 = layout.nodes.find((node) => node.id === "p1")!;
    const p2 = layout.nodes.find((node) => node.id === "p2")!;
    expect(p1.y).toBe(p2.y);
    expect(p2.x).toBeGreaterThan(p1.x + NODE_WIDTH);
  });

  it("retourne un layout vide pour une forêt vide", () => {
    expect(layoutGenealogy([])).toEqual({ nodes: [], edges: [] });
  });

  // v3 : seule différence volontaire avec le moteur existant (voir
  // `familyCoupleGap` dans layout-v3.ts) — bug utilisateur Jonathan Swale /
  // Anne-Karine Simeoni (`arbre-importe-2`), constaté après que la v3 a
  // restreint la bascule "Afficher les parents" aux ascendants par le sang :
  // un conjoint sans AUCUN parent connu ni boîte d'ajout ouverte (jamais
  // possible pour lui en v3, canToggleParents=false) ne doit plus se voir
  // écarté de son époux·se en fonction de l'ascendance de ce dernier — rien
  // ne pourrait s'y chevaucher (rangées différentes).
  it("v3 : n'écarte pas un conjoint sans aucun parent connu ni boîte d'ajout de l'ascendance réelle de son époux·se", () => {
    const spouse = person("spouse", "FEMALE");
    const pivot = person("pivot");
    const layout = layoutGenealogy([
      family("pivot,spouse", [pivot, spouse], {
        parents: [
          {
            adult: pivot,
            family: family("grandpa,grandma", [person("grandpa"), person("grandma", "FEMALE")], {
              parents: [
                {
                  adult: person("grandpa"),
                  family: family("ggp1,ggm1", [
                    person("ggp1"),
                    person("ggm1", "FEMALE"),
                  ]),
                },
                {
                  adult: person("grandma", "FEMALE"),
                  family: family("ggp2,ggm2", [
                    person("ggp2"),
                    person("ggm2", "FEMALE"),
                  ]),
                },
              ],
            }),
          },
        ],
      }),
    ]);
    const gap = Math.abs(
      layout.nodes.find((n) => n.id === "pivot")!.x -
        layout.nodes.find((n) => n.id === "spouse")!.x,
    );
    // Écart minimal entre les deux blocs (28px, `COUPLE_GAP`) — pas élargi
    // pour l'ascendance sur 3 générations du pivot, qui n'a rien à voir avec
    // "spouse" (rangées différentes, jamais de chevauchement possible).
    expect(gap).toBe(NODE_WIDTH + 28);
  });

  // v3 : seconde différence volontaire (voir `withElsewhereCentered` dans
  // layout-v3.ts) — bug utilisateur, arbre réel `arbre-importe-2` : Josette
  // (enfant de "georges,jacqueline", avec deux frères, Jacky et Sylvestre)
  // est mariée à Patrick (enfant de "robert,josiane", avec une sœur,
  // Françoise) — les deux ascendances sont affichées côte à côte. Josette est
  // rendue "elsewhere" dans SA PROPRE fratrie avec une réservation très
  // asymétrique (quasi rien du côté opposé à Patrick, énormément du côté de
  // Patrick, dont l'ascendance peut être large). Le comportement historique
  // place "elsewhere" au milieu de la fratrie par simple compte d'indices,
  // sans tenir compte de cette asymétrie — l'un de ses deux frères (celui du
  // côté de l'énorme réservation) se retrouvait poussé à des centaines de
  // pixels de sa fratrie, alors que rien de ce côté ne pouvait jamais
  // chevaucher son bloc.
  it('v3 : garde une fratrie compacte autour d\'un enfant "elsewhere" marié à quelqu\'un ayant sa propre ascendance', () => {
    const jonathan = person("jonathan");
    const sarah = person("sarah", "FEMALE");
    const josette = person("josette", "FEMALE");
    const patrick = person("patrick");
    const jacky = person("jacky");
    const sylvestre = person("sylvestre");
    const francoise = person("francoise", "FEMALE");

    const georgesFamily = family(
      "georges,jacqueline",
      [person("georges"), person("jacqueline", "FEMALE")],
      {
        children: [
          { kind: "elsewhere", person: josette },
          { kind: "leaf", person: jacky },
          { kind: "leaf", person: sylvestre },
        ],
      },
    );
    const robertFamily = family(
      "robert,josiane",
      [person("robert"), person("josiane", "FEMALE")],
      {
        children: [
          { kind: "elsewhere", person: patrick },
          { kind: "leaf", person: francoise },
        ],
      },
    );
    const layout = layoutGenealogy([
      family("patrick,josette", [patrick, josette], {
        parents: [
          { adult: josette, family: georgesFamily },
          { adult: patrick, family: robertFamily },
        ],
        children: [
          { kind: "leaf", person: jonathan },
          { kind: "leaf", person: sarah },
        ],
      }),
    ]);
    const byId = new Map(layout.nodes.map((n) => [n.id, n]));
    const xs = ["jacky", "sylvestre", "josette"]
      .map((id) => byId.get(id)!.x)
      .sort((a, b) => a - b);
    // Toute la fratrie Georges/Jacqueline (Jacky, Sylvestre, Josette) tient
    // sur un intervalle resserré — pas des centaines de pixels pour protéger
    // l'ascendance de Patrick, jamais du côté de cette fratrie-ci.
    const span = xs[xs.length - 1]! - xs[0]!;
    const maxNormalSpan = 2 * (NODE_WIDTH + 48); // deux écarts normaux, trois personnes
    expect(span).toBeLessThanOrEqual(maxNormalSpan);
  });

  // v3 : troisième différence volontaire (voir le calcul de `coupleOnlyWidth`
  // dans `layoutFamily`, layout-v3.ts) — bug utilisateur, arbre réel
  // `arbre-importe-2` : même scénario que le test précédent, mais Jonathan
  // (enfant de Josette et Patrick) a lui-même une conjointe (Anne-Karine).
  // Avant ce troisième correctif, le frère/sœur adjacent à Josette (côté
  // Patrick) restait plus écarté que les autres (~254px au lieu de 148px) :
  // la réservation utilisait la largeur de la génération des ENFANTS de
  // Josette (Jonathan + Anne-Karine, une génération plus bas, jamais en
  // collision verticale avec la fratrie de Josette) au lieu de la largeur du
  // seul couple Josette/Patrick.
  it("v3 : le conjoint d'un enfant de l'enfant \"elsewhere\" n'élargit pas l'écart dans sa fratrie", () => {
    const jonathan = person("jonathan");
    const anneKarine = person("anneKarine", "FEMALE");
    const sarah = person("sarah", "FEMALE");
    const josette = person("josette", "FEMALE");
    const patrick = person("patrick");
    const jacky = person("jacky");
    const sylvestre = person("sylvestre");
    const francoise = person("francoise", "FEMALE");

    const georgesFamily = family(
      "georges,jacqueline",
      [person("georges"), person("jacqueline", "FEMALE")],
      {
        children: [
          { kind: "elsewhere", person: josette },
          { kind: "leaf", person: jacky },
          { kind: "leaf", person: sylvestre },
        ],
      },
    );
    const robertFamily = family(
      "robert,josiane",
      [person("robert"), person("josiane", "FEMALE")],
      {
        children: [
          { kind: "elsewhere", person: patrick },
          { kind: "leaf", person: francoise },
        ],
      },
    );
    const layout = layoutGenealogy([
      family("patrick,josette", [patrick, josette], {
        parents: [
          { adult: josette, family: georgesFamily },
          { adult: patrick, family: robertFamily },
        ],
        children: [
          {
            kind: "family",
            person: jonathan,
            parentIds: [patrick.id, josette.id],
            family: family("jonathan,anneKarine", [jonathan, anneKarine], { children: [] }),
          },
          { kind: "leaf", person: sarah },
        ],
      }),
    ]);
    const byId = new Map(layout.nodes.map((n) => [n.id, n]));
    const gap = (a: string, b: string) => Math.abs(byId.get(a)!.x - byId.get(b)!.x);
    const normalGap = NODE_WIDTH + 48;
    // Toute la fratrie Georges/Jacqueline reste écartée uniformément, y
    // compris le frère (Sylvestre) adjacent à Josette côté Patrick.
    expect(gap("jacky", "sylvestre")).toBe(normalGap);
    expect(gap("sylvestre", "josette")).toBe(normalGap);
    // Idem côté Robert/Josiane pour Françoise, adjacente à Patrick.
    expect(gap("patrick", "francoise")).toBe(normalGap);
  });

  // v3 : quatrième différence volontaire (voir le calcul de `reference` dans
  // `placeChildrenOffsets`, layout-v3.ts) — demande utilisateur : « centrer
  // au maximum les parents sur leurs enfants sauf cas bloquant ». Même
  // scénario que les tests précédents (Georges/Jacqueline, parents de Jacky,
  // Sylvestre et Josette — cette dernière mariée à Patrick, dont
  // l'ascendance est elle aussi affichée) : le moteur existant exclut
  // ENTIÈREMENT Josette (enfant "elsewhere", toujours considéré "large") du
  // calcul du centre de la fratrie, ne centrant Georges/Jacqueline que sur
  // Jacky et Sylvestre — décalage constaté de 74px par rapport au vrai
  // centre des 3 cartes sur l'arbre réel `arbre-importe-2`. Ce fork inclut
  // désormais la carte de Josette dans ce calcul (plafonnée à sa seule
  // demi-largeur visuelle, sans sa réservation excédentaire côté Patrick).
  it("v3 : centre l'ascendant sur le centre visuel réel de toute la fratrie, y compris un enfant \"elsewhere\"", () => {
    const jonathan = person("jonathan");
    const sarah = person("sarah", "FEMALE");
    const josette = person("josette", "FEMALE");
    const patrick = person("patrick");
    const jacky = person("jacky");
    const sylvestre = person("sylvestre");
    const francoise = person("francoise", "FEMALE");

    const georgesFamily = family(
      "georges,jacqueline",
      [person("georges"), person("jacqueline", "FEMALE")],
      {
        children: [
          { kind: "elsewhere", person: josette },
          { kind: "leaf", person: jacky },
          { kind: "leaf", person: sylvestre },
        ],
      },
    );
    const robertFamily = family(
      "robert,josiane",
      [person("robert"), person("josiane", "FEMALE")],
      {
        children: [
          { kind: "elsewhere", person: patrick },
          { kind: "leaf", person: francoise },
        ],
      },
    );
    const layout = layoutGenealogy([
      family("patrick,josette", [patrick, josette], {
        parents: [
          { adult: josette, family: georgesFamily },
          { adult: patrick, family: robertFamily },
        ],
        children: [
          { kind: "leaf", person: jonathan },
          { kind: "leaf", person: sarah },
        ],
      }),
    ]);
    const byId = new Map(layout.nodes.map((n) => [n.id, n]));
    const centerOf = (id: string) => byId.get(id)!.x + NODE_WIDTH / 2;
    const georgesCoupleCenter = (centerOf("georges") + centerOf("jacqueline")) / 2;
    const childrenCenter = (centerOf("jacky") + centerOf("josette")) / 2;
    expect(georgesCoupleCenter).toBeCloseTo(childrenCenter, 0);

    const robertCoupleCenter = (centerOf("robert") + centerOf("josiane")) / 2;
    const robertChildrenCenter = (centerOf("patrick") + centerOf("francoise")) / 2;
    expect(robertCoupleCenter).toBeCloseTo(robertChildrenCenter, 0);
  });

  // v3 : cinquième différence volontaire (voir `isWideChild` dans
  // `placeChildrenOffsets`, layout-v3.ts) — demande utilisateur : le conjoint
  // d'un frère/sœur (même sans descendance affichée) ne doit jamais influencer
  // où l'ascendant se centre. Même scénario que le test précédent
  // (`arbre-importe-2`), mais Sylvestre — au milieu de la fratrie une fois
  // réordonnée (Jacky, Sylvestre, Josette) — a une conjointe, Christine, sans
  // enfant. Avant ce correctif, seul un couple AVEC descendance affichée
  // était exclu du calcul de centrage (`isWideChild`) : un couple sans
  // enfant restait pleinement inclus, décalant l'ascendant vers ce côté.
  it("v3 : le conjoint d'un enfant, même sans descendance affichée, n'influence jamais le centrage de l'ascendant", () => {
    const jonathan = person("jonathan");
    const sarah = person("sarah", "FEMALE");
    const josette = person("josette", "FEMALE");
    const patrick = person("patrick");
    const jacky = person("jacky");
    const sylvestre = person("sylvestre");
    const christine = person("christine", "FEMALE");
    const francoise = person("francoise", "FEMALE");

    const buildLayout = (sylvestreHasSpouse: boolean) => {
      const georgesFamily = family(
        "georges,jacqueline",
        [person("georges"), person("jacqueline", "FEMALE")],
        {
          children: [
            { kind: "elsewhere", person: josette },
            { kind: "leaf", person: jacky },
            sylvestreHasSpouse
              ? {
                  kind: "family",
                  person: sylvestre,
                  family: family("sylvestre,christine", [sylvestre, christine], { children: [] }),
                }
              : { kind: "leaf", person: sylvestre },
          ],
        },
      );
      const robertFamily = family(
        "robert,josiane",
        [person("robert"), person("josiane", "FEMALE")],
        {
          children: [
            { kind: "elsewhere", person: patrick },
            { kind: "leaf", person: francoise },
          ],
        },
      );
      return layoutGenealogy([
        family("patrick,josette", [patrick, josette], {
          parents: [
            { adult: josette, family: georgesFamily },
            { adult: patrick, family: robertFamily },
          ],
          children: [
            { kind: "leaf", person: jonathan },
            { kind: "leaf", person: sarah },
          ],
        }),
      ]);
    };
    const centerOf = (layout: ReturnType<typeof buildLayout>, id: string) =>
      layout.nodes.find((n) => n.id === id)!.x + NODE_WIDTH / 2;
    const georgesCoupleCenter = (layout: ReturnType<typeof buildLayout>) =>
      (centerOf(layout, "georges") + centerOf(layout, "jacqueline")) / 2;

    const withSpouse = buildLayout(true);
    const withoutSpouse = buildLayout(false);
    // Que Sylvestre ait une conjointe (Christine) ou non ne change rien à la
    // position de Georges/Jacqueline — Christine, simple conjointe au milieu
    // de la fratrie (jamais aux deux extrémités), ne pèse jamais dans ce
    // calcul.
    expect(georgesCoupleCenter(withSpouse)).toBeCloseTo(georgesCoupleCenter(withoutSpouse), 0);
    // Christine reste bien placée à côté de Sylvestre, entre Jacky et
    // Josette (jamais au-delà).
    expect(Math.abs(centerOf(withSpouse, "christine") - centerOf(withSpouse, "sylvestre"))).toBe(
      NODE_WIDTH + 28,
    );
  });

  // v3 : sixième différence volontaire (voir `singleChildAncestry` dans la
  // boucle des ancêtres, layout-v3.ts) — bug utilisateur, arbre réel
  // `arbre-importe-2` : Patrick/Josette (une seule ascendance affichée,
  // celle de Jonathan) n'étaient pas centrés sur Jonathan et Sarah, mais
  // décalés vers Anne-Karine (conjointe de Jonathan) — le moteur historique
  // centre une ascendance UNIQUE sur le couple ENTIER du pivot (`centerX`),
  // ce qui est correct quand ce couple n'a aucun autre enfant (rien à
  // réconcilier, voir le test "empile la famille des parents de chaque
  // adulte au-dessus de son bloc" plus haut, comportement inchangé), mais
  // pas dès que le pivot a un frère/sœur réel (Sarah) : le conjoint du pivot
  // pesait alors dans le centrage au même titre qu'elle.
  it("v3 : une ascendance unique se centre sur le pivot et ses frères/sœurs réels, pas sur le couple entier du pivot, dès qu'il en a", () => {
    const jonathan = person("jonathan");
    const anneKarine = person("anneKarine", "FEMALE");
    const sarah = person("sarah", "FEMALE");
    const patrick = person("patrick");
    const josette = person("josette", "FEMALE");

    const patrickJosetteFamily = family("patrick,josette", [patrick, josette], {
      children: [
        { kind: "elsewhere", person: jonathan },
        { kind: "leaf", person: sarah, parentIds: [patrick.id, josette.id] },
      ],
    });
    const layout = layoutGenealogy([
      family("jonathan,anneKarine", [jonathan, anneKarine], {
        parents: [{ adult: jonathan, family: patrickJosetteFamily }],
      }),
    ]);
    const byId = new Map(layout.nodes.map((n) => [n.id, n]));
    const centerOf = (id: string) => byId.get(id)!.x + NODE_WIDTH / 2;
    const ancestorCenter = (centerOf("patrick") + centerOf("josette")) / 2;
    const realChildrenCenter = (centerOf("jonathan") + centerOf("sarah")) / 2;
    expect(ancestorCenter).toBeCloseTo(realChildrenCenter, 0);
  });
});

// Régression : sur un arbre réel (GEDCOM Swale.ged), plusieurs enfants
// d'une même fratrie ayant chacun un conjoint provoquaient un chevauchement
// visuel — l'ascendant (les grands-parents) réservait zéro largeur pour le
// pivot (déjà rendu plus bas via `parents`), recentrant toute la fratrie
// restante sur l'emplacement du pivot. Corrigé en conservant une entrée
// "elsewhere" dans `GenealogyFamily.children` (réservation de place, sans
// re-rendu) et en alignant la mise en page de l'ascendant sur la position
// réelle, déjà connue, du pivot plutôt que sur son propre couple.
describe("layoutGenealogy — pas de chevauchement (fratrie + conjoints)", () => {
  const p = (id: string, gender = "UNKNOWN"): GenealogyPerson => ({
    id,
    slug: id,
    displayForm: id,
    gender,
  });
  const pc = (id: string, parents: string[], child: string): GenealogyRelation => ({
    id,
    type: "PARENT_CHILD",
    participations: [
      ...parents.map((personId) => ({ personId, role: "PARENT" })),
      { personId: child, role: "CHILD" },
    ],
  });
  const u = (id: string, a: string, b: string): GenealogyRelation => ({
    id,
    type: "UNION",
    participations: [
      { personId: a, role: "SPOUSE" },
      { personId: b, role: "SPOUSE" },
    ],
  });
  const rectsOverlap = (
    a: { x: number; y: number },
    b: { x: number; y: number },
  ): boolean => {
    const ax2 = a.x + NODE_WIDTH;
    const ay2 = a.y + NODE_HEIGHT;
    const bx2 = b.x + NODE_WIDTH;
    const by2 = b.y + NODE_HEIGHT;
    return a.x < bx2 && ax2 > b.x && a.y < by2 && ay2 > b.y;
  };
  const assertNoOverlap = (persons: GenealogyPerson[], relations: GenealogyRelation[]) => {
    const forest = buildGenealogyForest(persons, relations);
    const layout = layoutGenealogy(forest);
    expect(layout.nodes.length).toBe(persons.length);
    const overlaps: string[] = [];
    for (let i = 0; i < layout.nodes.length; i += 1) {
      for (let j = i + 1; j < layout.nodes.length; j += 1) {
        if (rectsOverlap(layout.nodes[i], layout.nodes[j])) {
          overlaps.push(`${layout.nodes[i].id} <-> ${layout.nodes[j].id}`);
        }
      }
    }
    expect(overlaps).toEqual([]);
  };

  it("plusieurs enfants d'une fratrie ont chacun un conjoint et des enfants", () => {
    const persons: GenealogyPerson[] = [p("gf", "MALE"), p("gm", "FEMALE")];
    const relations: GenealogyRelation[] = [];
    const kids = ["k1", "k2", "k3", "k4", "k5", "k6"];
    for (const k of kids) {
      persons.push(p(k));
      relations.push(pc(`pc-${k}`, ["gf", "gm"], k));
    }
    for (const k of ["k1", "k3", "k5"]) {
      const spouse = `${k}-sp`;
      persons.push(p(spouse));
      relations.push(u(`u-${k}`, k, spouse));
      for (let i = 0; i < 2; i += 1) {
        const gc = `${k}-gc${i}`;
        persons.push(p(gc));
        relations.push(pc(`pc-${gc}`, [k, spouse], gc));
      }
    }
    assertNoOverlap(persons, relations);
  });

  it("le pivot (celui qui fonde une famille) n'est pas le premier de la fratrie", () => {
    const persons: GenealogyPerson[] = [p("gf", "MALE"), p("gm", "FEMALE")];
    const relations: GenealogyRelation[] = [];
    const kids = ["k1", "k2", "k3", "k4", "k5"];
    for (const k of kids) {
      persons.push(p(k));
      relations.push(pc(`pc-${k}`, ["gf", "gm"], k));
    }
    const spouse = "k3-sp";
    persons.push(p(spouse));
    relations.push(u("u-k3", "k3", spouse));
    for (let i = 0; i < 3; i += 1) {
      const gc = `k3-gc${i}`;
      persons.push(p(gc));
      relations.push(pc(`pc-${gc}`, ["k3", spouse], gc));
    }
    assertNoOverlap(persons, relations);
  });

  it("trois générations d'ascendants avec fratrie à chaque niveau", () => {
    const persons: GenealogyPerson[] = [p("ggf", "MALE"), p("ggm", "FEMALE")];
    const relations: GenealogyRelation[] = [];
    for (const id of ["g1", "g2", "g3"]) {
      persons.push(p(id));
      relations.push(pc(`pc-${id}`, ["ggf", "ggm"], id));
    }
    persons.push(p("g1-sp"));
    relations.push(u("u-g1", "g1", "g1-sp"));
    for (const id of ["p1", "p2", "p3"]) {
      persons.push(p(id));
      relations.push(pc(`pc-${id}`, ["g1", "g1-sp"], id));
    }
    persons.push(p("p1-sp"));
    relations.push(u("u-p1", "p1", "p1-sp"));
    for (const id of ["c1", "c2"]) {
      persons.push(p(id));
      relations.push(pc(`pc-${id}`, ["p1", "p1-sp"], id));
    }
    assertNoOverlap(persons, relations);
  });

  // Régression distincte, découverte en vérifiant le correctif ci-dessus sur
  // l'arbre réel (Swale.ged) : le tronc reliant un couple ascendant à son
  // enfant pivot (rendu "elsewhere" plus bas, cf. tree.ts) utilisait par
  // erreur la position du pivot dans SA PROPRE rangée (`adultX`, un repère
  // sans rapport) comme abscisse du tronc, au lieu de la position réelle du
  // couple ascendant — le trait semblait alors flotter, détaché des boîtes
  // des ascendants, alors que les traits vers la fratrie normale de ce même
  // ascendant partaient bien du bon endroit (chacun visible séparément,
  // donnant l'impression de traits qui se rejoignent/se chevauchent).
  it("le tronc vers le pivot part du même point que le tronc vers sa fratrie ascendante", () => {
    const persons: GenealogyPerson[] = [p("gf", "MALE"), p("gm", "FEMALE")];
    const relations: GenealogyRelation[] = [
      pc("pc-tante", ["gf", "gm"], "tante"),
      pc("pc-pivot", ["gf", "gm"], "pivot"),
    ];
    persons.push(p("tante"), p("pivot"), p("pivot-sp"));
    relations.push(u("u-pivot", "pivot", "pivot-sp"));
    persons.push(p("enfant"));
    relations.push(pc("pc-enfant", ["pivot", "pivot-sp"], "enfant"));

    const forest = buildGenealogyForest(persons, relations);
    const layout = layoutGenealogy(forest);

    const childEdges = layout.edges.filter((e) => e.kind === "child");
    const trunkToTante = childEdges.find((e) => e.target === "tante")!;
    const trunkToPivot = childEdges.find((e) => e.target === "pivot")!;
    // Même famille ascendante (gf,gm), donc même point de départ pour les
    // deux : le tronc vers le pivot doit partir du MÊME `trunk.x` que celui
    // vers sa tante, pas de la position du pivot dans sa propre famille.
    expect(trunkToPivot.trunk!.x).toBe(trunkToTante.trunk!.x);
    expect(trunkToPivot.trunk!.busY).toBe(trunkToTante.trunk!.busY);
  });

  // Même régression, mais avec DEUX ascendances simultanées (père et mère
  // du pivot toutes deux affichées) : chacune doit ancrer son propre tronc
  // sur SA PROPRE position réelle (pas sur celle de l'autre, ni sur celle
  // du pivot), tout en restant cohérente avec sa propre fratrie.
  it("chaque ascendance ancre son tronc sur sa propre position avec deux ascendances", () => {
    const persons: GenealogyPerson[] = [
      p("pgf", "MALE"),
      p("pgm", "FEMALE"),
      p("mgf", "MALE"),
      p("mgm", "FEMALE"),
    ];
    const relations: GenealogyRelation[] = [
      pc("pc-oncle", ["pgf", "pgm"], "oncle"),
      pc("pc-papa", ["pgf", "pgm"], "papa"),
      pc("pc-tante", ["mgf", "mgm"], "tante"),
      pc("pc-maman", ["mgf", "mgm"], "maman"),
    ];
    persons.push(p("oncle"), p("papa"), p("tante"), p("maman"), p("enfant"));
    relations.push(u("u-parents", "papa", "maman"));
    relations.push(pc("pc-enfant", ["papa", "maman"], "enfant"));

    const forest = buildGenealogyForest(persons, relations);
    const layout = layoutGenealogy(forest);

    const childEdges = layout.edges.filter((e) => e.kind === "child");
    const trunkToOncle = childEdges.find((e) => e.target === "oncle")!;
    const trunkToPapa = childEdges.find((e) => e.target === "papa")!;
    const trunkToTante = childEdges.find((e) => e.target === "tante")!;
    const trunkToMaman = childEdges.find((e) => e.target === "maman")!;
    expect(trunkToPapa.trunk!.x).toBe(trunkToOncle.trunk!.x);
    expect(trunkToMaman.trunk!.x).toBe(trunkToTante.trunk!.x);
    // Les deux ascendances restent bien deux points de départ distincts.
    expect(trunkToPapa.trunk!.x).not.toBe(trunkToMaman.trunk!.x);
  });

  // Régression : arbre de démonstration `/trees/sample` (demande utilisateur
  // : « cache 'Vue d'ensemble' et constate que quand tu clic sur voir
  // parents de Jonathan ça se superpose avec ceux de Claire »). Jonathan et
  // Claire fondent une famille ; Claire a ses propres parents connus (sans
  // fratrie), Jonathan aussi (AVEC une sœur, Sarah). Étendre les ascendants
  // de Jonathan faisait chevaucher Sarah (fratrie de Jonathan, positionnée
  // dans la génération des ascendants) avec Claire elle-même (dans la
  // génération du couple) : la réservation pour Jonathan dans la fratrie de
  // SES parents utilisait une largeur symétrique autour de son propre bloc,
  // alors que son couple (Jonathan+Claire+enfant) n'est PAS centré sur ce
  // bloc — corrigé en réservant une largeur asymétrique (voir
  // `ReservedExtent`).
  it("la fratrie d'un ascendant ne chevauche pas le conjoint du pivot dans l'autre génération", () => {
    const persons: GenealogyPerson[] = [
      p("jonathan"),
      p("claire"),
      p("william"),
      p("josette"),
      p("patrick"),
      p("laurence"),
      p("gerard"),
      p("sarah"),
    ];
    const relations: GenealogyRelation[] = [
      u("u1", "jonathan", "claire"),
      pc("pc1", ["jonathan", "claire"], "william"),
      pc("pc4", ["laurence", "gerard"], "claire"),
      pc("pc5", ["josette", "patrick"], "jonathan"),
      pc("pc6", ["josette", "patrick"], "sarah"),
    ];
    assertNoOverlap(persons, relations);
  });

  // Demande utilisateur : « la relation entre Claire et les enfants est
  // fausse. quand la relation Jonathan/Claire est affichée, il faut une
  // relation vers William (enfant de ces deux parents) et Iliana et Julie
  // ensemble mais uniquement reliée à Claire (car ne sont pas les enfants
  // de Jonathan) ». Les enfants fusionnés depuis une autre union de Claire
  // (voir `withMergedChildren`, `GenealogyChild.parentIds`) doivent ancrer
  // leur tronc sur Claire seule, jamais sur le milieu du couple affiché.
  it("ancre le tronc d'un enfant fusionné sur son seul parent réel, pas sur le conjoint affiché à ses côtés", () => {
    const persons: GenealogyPerson[] = [
      p("claire"),
      p("jonathan"),
      p("marco"),
      p("yannick"),
      p("william"),
      p("iliana"),
      p("julie"),
    ];
    const relations: GenealogyRelation[] = [
      u("u-jc", "jonathan", "claire"),
      u("u-mc", "marco", "claire"),
      u("u-yc", "yannick", "claire"),
      pc("pc-w", ["jonathan", "claire"], "william"),
      pc("pc-i", ["marco", "claire"], "iliana"),
      pc("pc-j", ["yannick", "claire"], "julie"),
    ];

    const forest = buildGenealogyForest(persons, relations, {
      activeSpouseOf: { claire: "jonathan" },
    });
    const layout = layoutGenealogy(forest);

    const claireX = layout.nodes.find((n) => n.id === "claire")!.x;
    const jonathanX = layout.nodes.find((n) => n.id === "jonathan")!.x;
    // Milieu géométrique du couple (centre à centre, pas bord à bord).
    const coupleMidX = (claireX + jonathanX) / 2 + NODE_WIDTH / 2;

    const trunkTo = (targetId: string) =>
      layout.edges.find((e) => e.kind === "child" && e.target === targetId)!.trunk!.x;

    // William : enfant réel des deux (Jonathan affiché) — tronc au milieu du couple.
    expect(trunkTo("william")).toBe(coupleMidX);
    // Iliana et Julie : enfants de Claire avec un conjoint NON affiché —
    // tronc ancré sur Claire seule, jamais sur Jonathan.
    expect(trunkTo("iliana")).toBe(claireX + NODE_WIDTH / 2);
    expect(trunkTo("julie")).toBe(claireX + NODE_WIDTH / 2);
    expect(trunkTo("iliana")).not.toBe(coupleMidX);
    expect(trunkTo("julie")).not.toBe(coupleMidX);

    // Pas seulement une abscisse différente : le palier horizontal (busY)
    // doit lui aussi différer, sinon les segments horizontaux des deux
    // troncs se chevauchent au même niveau et se confondent visuellement en
    // une seule ligne à l'écran (capture d'écran utilisateur : William,
    // Iliana et Julie semblaient tous les trois reliés au couple affiché).
    const busYOf = (targetId: string) =>
      layout.edges.find((e) => e.kind === "child" && e.target === targetId)!.trunk!.busY;
    expect(busYOf("william")).not.toBe(busYOf("iliana"));
    // Iliana et Julie partagent le même parent réel (Claire seule) : même
    // palier entre elles deux, c'est un seul tronc partagé légitime.
    expect(busYOf("iliana")).toBe(busYOf("julie"));
  });

  // Demande utilisateur : au-delà du tronc (test précédent), les BLOCS
  // d'Iliana et Julie doivent eux-mêmes être centrés près de Claire plutôt
  // que dispersés par ordre de naissance dans toute la fratrie (voir
  // `withChildrenGroupedByParent`, `placeChildrenOffsets`).
  it("centre le bloc des enfants fusionnés près de leur seul parent réel, pas au milieu de toute la fratrie", () => {
    const persons: GenealogyPerson[] = [
      p("claire"),
      p("jonathan"),
      p("marco"),
      p("yannick"),
      p("william"),
      p("iliana"),
      p("julie"),
    ];
    const relations: GenealogyRelation[] = [
      u("u-jc", "jonathan", "claire"),
      u("u-mc", "marco", "claire"),
      u("u-yc", "yannick", "claire"),
      pc("pc-w", ["jonathan", "claire"], "william"),
      pc("pc-i", ["marco", "claire"], "iliana"),
      pc("pc-j", ["yannick", "claire"], "julie"),
    ];

    const forest = buildGenealogyForest(persons, relations, {
      activeSpouseOf: { claire: "jonathan" },
    });
    const layout = layoutGenealogy(forest);
    const centerOf = (id: string) => layout.nodes.find((n) => n.id === id)!.x + NODE_WIDTH / 2;

    const claireCenter = centerOf("claire");
    const jonathanCenter = centerOf("jonathan");
    const groupMid = (centerOf("iliana") + centerOf("julie")) / 2;

    // Le milieu du groupe Iliana/Julie doit rester du côté de Claire, et
    // nettement plus proche d'elle que de Jonathan (qui n'est le parent
    // d'aucune des deux) — sans quoi le regroupement par parent réel n'aurait
    // aucun effet visible sur la position des blocs eux-mêmes.
    expect(Math.abs(groupMid - claireCenter)).toBeLessThan(
      Math.abs(groupMid - jonathanCenter),
    );
    // Repère de non-régression : la largeur cumulée d'Iliana et Julie (deux
    // NODE_WIDTH) laisse un écart irréductible avec Claire tant que William
    // occupe le centre du couple — mais bien moindre qu'avant ce correctif
    // (où le groupe pouvait se retrouver à plus de deux largeurs de bloc de
    // Claire, dispersé par simple ordre de naissance dans toute la fratrie).
    expect(Math.abs(groupMid - claireCenter)).toBeLessThan(NODE_WIDTH);
  });
});
