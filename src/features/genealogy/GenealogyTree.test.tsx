/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GenealogyTree } from "@/features/genealogy/GenealogyTree";
import type { GenealogyFamily } from "@/lib/domain/genealogy/tree";

vi.mock("@xyflow/react", () => ({
  ReactFlow: ({ nodes, edges, nodeTypes }: any) => {
    const PersonNode = nodeTypes.person;
    return (
      <div data-testid="reactflow">
        {nodes.map((node: any) => (
          <PersonNode key={node.id} id={node.id} data={node.data} />
        ))}
        <span data-testid="flow-edge-count">{edges.length}</span>
        <span data-testid="flow-edge-kinds">
          {edges.map((edge: any) => `${edge.type}|${edge.className}`).join(",")}
        </span>
      </div>
    );
  },
  Background: () => null,
  BackgroundVariant: { Dots: "dots" },
  Controls: () => null,
  MiniMap: () => null,
  Handle: ({ id, type }: any) => (
    <span data-testid="person-handle" data-handle-id={id} data-handle-type={type} />
  ),
  Position: { Top: "top", Bottom: "bottom", Left: "left", Right: "right" },
  MarkerType: { ArrowClosed: "arrowclosed" },
}));

const forestWith = (
  overrides: Partial<GenealogyFamily>,
): GenealogyFamily[] => [
  {
    key: "pa,ma",
    adults: [
      { id: "pa", slug: "pa", displayForm: "Pa", gender: "MALE" },
      { id: "ma", slug: "ma", displayForm: "Ma", gender: "FEMALE" },
    ],
    children: [],
    parents: [],
    ...overrides,
  },
];

describe("GenealogyTree", () => {
  it("donne à chaque bloc personne des poignées source et cible pour les arêtes", () => {
    render(<GenealogyTree forest={forestWith({})} />);

    // pa + ma = 2 blocs × 4 poignées (top/bottom source, left/right).
    const handles = screen.getAllByTestId("person-handle");
    expect(handles).toHaveLength(8);
    // Chaque bloc possède une source (bottom) et une cible (top).
    const blocks = screen.getAllByRole("link", { name: /^(Pa|Ma)$/ });
    for (const block of blocks) {
      const hs = block.querySelectorAll('[data-testid="person-handle"]');
      expect(hs.length).toBe(4);
      expect(block.querySelector('[data-handle-type="source"]')).not.toBeNull();
      expect(block.querySelector('[data-handle-type="target"]')).not.toBeNull();
    }
  });

  it("affiche prénoms, nom et années sur des lignes dédiées dans le bloc", () => {
    render(
      <GenealogyTree
        forest={[
          {
            key: "jdoe",
            adults: [
              {
                id: "jdoe",
                slug: "jdoe",
                displayForm: "Jean Dupont",
                givenNames: ["Jean", "Paul"],
                surnameParts: ["Dupont", "de la Tour"],
                gender: "MALE",
                birthYear: 1800,
                deathYear: 1870,
              },
            ],
            children: [],
            parents: [],
          },
        ]}
      />,
    );

    const link = screen.getByRole("link", { name: /Dupont/ });
    const name = link.querySelector(".genealogy-person-name");
    const surname = link.querySelector(".genealogy-person-surname");
    const years = link.querySelector(".genealogy-person-years");
    expect(name).toHaveTextContent("Jean Paul");
    expect(surname).toHaveTextContent("Dupont de la Tour");
    expect(years).toHaveTextContent("1800 – 1870");
  });

  it("donne aux lignes prénoms/nom le style de troncature (ellipse)", () => {
    // Le CSS réel n'est pas chargé en jsdom ; on vérifie que les éléments
    // portent bien les classes qui déclarent la troncature.
    render(
      <GenealogyTree
        forest={[
          {
            key: "long",
            adults: [
              {
                id: "long",
                slug: "long",
                displayForm: "AA BB CC",
                givenNames: ["Premier", "Second", "Troisieme"],
                surnameParts: ["Nomdefamilleextremementlong"],
                gender: "UNKNOWN",
              },
            ],
            children: [],
            parents: [],
          },
        ]}
      />,
    );

    const link = screen.getByRole("link");
    expect(link.querySelector(".genealogy-person-name")).not.toBeNull();
    expect(link.querySelector(".genealogy-person-surname")).not.toBeNull();
    expect(link.querySelector(".genealogy-person-text")).not.toBeNull();
  });

  it("affiche un message si la forêt est vide", () => {
    render(<GenealogyTree forest={[]} />);
    expect(screen.getByTestId("empty-genealogy")).toBeInTheDocument();
    expect(screen.queryByTestId("reactflow")).not.toBeInTheDocument();
  });

  it("affiche chaque personne dans son propre bloc (pas pa + ma)", () => {
    render(<GenealogyTree forest={forestWith({})} />);

    const paLink = screen.getByRole("link", { name: /Pa/ });
    const maLink = screen.getByRole("link", { name: /Ma/ });
    const paBlock = paLink.closest(".genealogy-person-box");
    const maBlock = maLink.closest(".genealogy-person-box");
    expect(paBlock).not.toBeNull();
    expect(maBlock).not.toBeNull();
    expect(paBlock).not.toBe(maBlock);
    expect(
      paBlock!.querySelector(".genealogy-person-head.genealogy-person-male"),
    ).not.toBeNull();
    expect(
      maBlock!.querySelector(
        ".genealogy-person-head.genealogy-person-female",
      ),
    ).not.toBeNull();
    expect(screen.queryByText("Pa + Ma")).not.toBeInTheDocument();
  });

  it("affiche prénom et années naissance/décès dans le bloc", () => {
    render(
      <GenealogyTree
        forest={[
          {
            key: "jean,ma",
            adults: [
              {
                id: "jean",
                slug: "jean",
                displayForm: "Jean Dupont",
                gender: "MALE",
                birthYear: 1800,
                deathYear: 1870,
              },
              {
                id: "ma",
                slug: "ma",
                displayForm: "Marie",
                gender: "FEMALE",
              },
            ],
            children: [],
            parents: [],
          },
        ]}
      />,
    );

    const jeanLink = screen.getByRole("link", { name: /Jean Dupont/ });
    expect(jeanLink).toHaveTextContent("Jean Dupont");
    expect(jeanLink).toHaveTextContent("1800 – 1870");
  });

  it("relie chaque bloc à sa famille de parents au-dessus", () => {
    render(
      <GenealogyTree
        forest={[
          {
            key: "pa,ma",
            adults: [
              { id: "pa", slug: "pa", displayForm: "Pa", gender: "MALE" },
              { id: "ma", slug: "ma", displayForm: "Ma", gender: "FEMALE" },
            ],
            children: [],
            parents: [
              {
                adult: { id: "pa", slug: "pa", displayForm: "Pa", gender: "MALE" },
                family: {
                  key: "papapa,mamapapa",
                  adults: [
                    {
                      id: "papapa",
                      slug: "papapa",
                      displayForm: "Papapa",
                      gender: "MALE",
                    },
                    {
                      id: "mamapapa",
                      slug: "mamapapa",
                      displayForm: "Mamapapa",
                      gender: "FEMALE",
                    },
                  ],
                  children: [],
                  parents: [],
                },
              },
              {
                adult: { id: "ma", slug: "ma", displayForm: "Ma", gender: "FEMALE" },
                family: {
                  key: "papa,ma",
                  adults: [
                    {
                      id: "gp",
                      slug: "gp",
                      displayForm: "Grand-pa",
                      gender: "MALE",
                    },
                    {
                      id: "gm",
                      slug: "gm",
                      displayForm: "Grand-ma",
                      gender: "FEMALE",
                    },
                  ],
                  children: [],
                  parents: [],
                },
              },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: /Papapa/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Mamapapa/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Grand-pa/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Grand-ma/ })).toBeInTheDocument();
    // 3 unions (pa/ma, papapa/mamapapa, gp/gm) + 2 troncs parent → enfant
    // (un seul lien par famille de parents, pas un par grand-parent).
    expect(screen.getByTestId("flow-edge-count")).toHaveTextContent("5");
  });

  it("remonte les arrière-grands-parents au-dessus de la famille de parents", () => {
    render(
      <GenealogyTree
        forest={[
          {
            key: "pa",
            adults: [
              { id: "pa", slug: "pa", displayForm: "Pa", gender: "MALE" },
            ],
            children: [],
            parents: [
              {
                adult: { id: "pa", slug: "pa", displayForm: "Pa", gender: "MALE" },
                family: {
                  key: "papapa",
                  adults: [
                    {
                      id: "papapa",
                      slug: "papapa",
                      displayForm: "Papapa",
                      gender: "MALE",
                    },
                  ],
                  children: [],
                  parents: [
                    {
                      adult: {
                        id: "papapa",
                        slug: "papapa",
                        displayForm: "Papapa",
                        gender: "MALE",
                      },
                      family: {
                        key: "arriere",
                        adults: [
                          {
                            id: "arriere",
                            slug: "arriere",
                            displayForm: "Arrière",
                            gender: "MALE",
                          },
                        ],
                        children: [],
                        parents: [],
                      },
                    },
                  ],
                },
              },
            ],
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("link", { name: /Arrière/ }),
    ).toBeInTheDocument();
    // 2 arêtes parent → enfant (papapa→pa, arriere→papapa).
    expect(screen.getByTestId("flow-edge-count")).toHaveTextContent("2");
  });

  it("développe la famille fondée par un enfant sous le couple", () => {
    render(
      <GenealogyTree
        forest={[
          {
            key: "papa,mama",
            adults: [
              { id: "papa", slug: "papa", displayForm: "Papa", gender: "MALE" },
              { id: "mama", slug: "mama", displayForm: "Mama", gender: "FEMALE" },
            ],
            parents: [],
            children: [
              {
                kind: "family",
                person: {
                  id: "julie",
                  slug: "julie",
                  displayForm: "Julie",
                  gender: "FEMALE",
                },
                family: {
                  key: "julie,duc",
                  adults: [
                    {
                      id: "julie",
                      slug: "julie",
                      displayForm: "Julie",
                      gender: "FEMALE",
                    },
                    {
                      id: "duc",
                      slug: "duc",
                      displayForm: "Duc",
                      gender: "MALE",
                    },
                  ],
                  children: [],
                  parents: [],
                },
              },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: /Julie/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Duc/ })).toBeInTheDocument();
    // 2 unions (papa/mama, julie/duc) + 1 tronc parent → julie (un seul
    // lien, plus de doublon papa→julie / mama→julie).
    expect(screen.getByTestId("flow-edge-count")).toHaveTextContent("3");
  });

  it("n'affiche ni icône d'extension des descendants ni bouton parents sans les contrôleurs correspondants", () => {
    render(<GenealogyTree forest={forestWith({})} />);
    expect(screen.queryByTestId("genealogy-expand-descendants")).not.toBeInTheDocument();
    expect(screen.queryByTestId("genealogy-toggle-parents")).not.toBeInTheDocument();
  });

  it("affiche l'icône d'extension des descendants seulement pour la personne en bordure", () => {
    render(
      <GenealogyTree
        forest={forestWith({})}
        boundary={{
          pa: { hasMoreAncestors: true, hasMoreDescendants: false },
          ma: { hasMoreAncestors: false, hasMoreDescendants: true },
        }}
        onExpand={vi.fn()}
      />,
    );
    const paCell = screen.getByRole("link", { name: /Pa/ }).closest(".genealogy-person-cell")!;
    const maCell = screen.getByRole("link", { name: /Ma/ }).closest(".genealogy-person-cell")!;
    expect(paCell.querySelector('[data-testid="genealogy-expand-descendants"]')).toBeNull();
    expect(maCell.querySelector('[data-testid="genealogy-expand-descendants"]')).not.toBeNull();
  });

  it("appelle onExpand(descendants) avec la personne au clic, sans naviguer", async () => {
    const user = userEvent.setup();
    const onExpand = vi.fn();
    render(
      <GenealogyTree
        forest={forestWith({})}
        boundary={{ ma: { hasMoreAncestors: false, hasMoreDescendants: true } }}
        onExpand={onExpand}
      />,
    );
    await user.click(screen.getByTestId("genealogy-expand-descendants"));
    expect(onExpand).toHaveBeenCalledWith("ma", "descendants");
  });

  it("désactive le bouton d'extension des descendants pendant le chargement", () => {
    render(
      <GenealogyTree
        forest={forestWith({})}
        boundary={{ ma: { hasMoreAncestors: false, hasMoreDescendants: true } }}
        expandingIds={new Set(["ma"])}
        onExpand={vi.fn()}
      />,
    );
    expect(screen.getByTestId("genealogy-expand-descendants")).toBeDisabled();
  });

  it("le bouton unique « Afficher les parents » déclenche onExpand(ancestors) quand des parents restent à charger", async () => {
    const user = userEvent.setup();
    const onExpand = vi.fn();
    render(
      <GenealogyTree
        forest={forestWith({})}
        boundary={{ pa: { hasMoreAncestors: true, hasMoreDescendants: false } }}
        onExpand={onExpand}
        onToggleVisibility={vi.fn()}
      />,
    );
    const paCell = screen.getByRole("link", { name: /Pa/ }).closest(".genealogy-person-cell")!;
    await user.click(paCell.querySelector('[data-testid="genealogy-toggle-parents"]')!);
    expect(onExpand).toHaveBeenCalledWith("pa", "ancestors");
  });

  it("sans parent connu ni restant à charger, le bouton bascule l'affichage des boîtes d'ajout au lieu de charger", async () => {
    const user = userEvent.setup();
    const onToggleAddParents = vi.fn();
    const onExpand = vi.fn();
    render(
      <GenealogyTree
        forest={forestWith({})}
        onExpand={onExpand}
        onToggleVisibility={vi.fn()}
        onToggleAddParents={onToggleAddParents}
      />,
    );
    const paCell = screen.getByRole("link", { name: /Pa/ }).closest(".genealogy-person-cell")!;
    await user.click(paCell.querySelector('[data-testid="genealogy-toggle-parents"]')!);
    expect(onToggleAddParents).toHaveBeenCalledWith("pa");
    expect(onExpand).not.toHaveBeenCalled();
  });

  it("affiche les deux boîtes d'ajout de parent une fois ouvertes, et transmet le rôle au clic", async () => {
    const user = userEvent.setup();
    const onAddParent = vi.fn();
    render(
      <GenealogyTree
        forest={forestWith({})}
        onToggleVisibility={vi.fn()}
        addParentsFor={new Set(["pa"])}
        onAddParent={onAddParent}
      />,
    );
    const paCell = screen.getByRole("link", { name: /Pa/ }).closest(".genealogy-person-cell")!;
    const maCell = screen.getByRole("link", { name: /Ma/ }).closest(".genealogy-person-cell")!;
    expect(paCell.querySelector('[data-testid="genealogy-add-parent-father"]')).not.toBeNull();
    expect(paCell.querySelector('[data-testid="genealogy-add-parent-mother"]')).not.toBeNull();
    expect(maCell.querySelector('[data-testid="genealogy-add-parents"]')).toBeNull();

    await user.click(paCell.querySelector('[data-testid="genealogy-add-parent-father"]')!);
    expect(onAddParent).toHaveBeenCalledWith("pa", "father");
  });

  it("ne montre pas les boîtes d'ajout quand des parents sont déjà connus ou restent à charger, même si demandées ouvertes", () => {
    render(
      <GenealogyTree
        forest={forestWith({})}
        hasParents={new Set(["pa"])}
        addParentsFor={new Set(["pa", "ma"])}
        boundary={{ ma: { hasMoreAncestors: true, hasMoreDescendants: false } }}
        onToggleVisibility={vi.fn()}
      />,
    );
    const paCell = screen.getByRole("link", { name: /Pa/ }).closest(".genealogy-person-cell")!;
    const maCell = screen.getByRole("link", { name: /Ma/ }).closest(".genealogy-person-cell")!;
    expect(paCell.querySelector('[data-testid="genealogy-add-parents"]')).toBeNull();
    expect(maCell.querySelector('[data-testid="genealogy-add-parents"]')).toBeNull();
  });

  it("n'affiche aucun bouton de bascule de conjoint sans conjoint alternatif", () => {
    render(<GenealogyTree forest={forestWith({})} onSwitchSpouse={vi.fn()} />);
    expect(screen.queryByTestId("genealogy-switch-spouse")).not.toBeInTheDocument();
  });

  it("affiche un bouton de bascule de conjoint seulement pour la personne concernée", () => {
    render(
      <GenealogyTree
        forest={forestWith({})}
        spouseAlternatives={{ pa: ["autre-epouse"] }}
        onSwitchSpouse={vi.fn()}
      />,
    );
    const paCell = screen.getByRole("link", { name: /Pa/ }).closest(".genealogy-person-cell")!;
    const maCell = screen.getByRole("link", { name: /Ma/ }).closest(".genealogy-person-cell")!;
    expect(paCell.querySelector('[data-testid="genealogy-switch-spouse"]')).not.toBeNull();
    expect(maCell.querySelector('[data-testid="genealogy-switch-spouse"]')).toBeNull();
  });

  it("avec un seul conjoint alternatif, bascule directement dessus au clic (pas de menu)", async () => {
    const user = userEvent.setup();
    const onSwitchSpouse = vi.fn();
    render(
      <GenealogyTree
        forest={forestWith({})}
        spouseAlternatives={{ pa: ["autre-epouse"] }}
        onSwitchSpouse={onSwitchSpouse}
      />,
    );
    await user.click(screen.getByTestId("genealogy-switch-spouse"));
    expect(onSwitchSpouse).toHaveBeenCalledWith("pa", "autre-epouse");
    expect(screen.queryByTestId("genealogy-switch-spouse-menu")).not.toBeInTheDocument();
  });

  it("avec plusieurs conjoints alternatifs, le clic ouvre un menu déroulant listant chacun par son nom", async () => {
    const user = userEvent.setup();
    const onSwitchSpouse = vi.fn();
    render(
      <GenealogyTree
        forest={forestWith({})}
        spouseAlternatives={{ pa: ["epouse2", "epouse3"] }}
        personById={
          new Map([
            ["epouse2", { id: "epouse2", slug: "epouse2", displayForm: "Épouse Deux", gender: "FEMALE" }],
            ["epouse3", { id: "epouse3", slug: "epouse3", displayForm: "Épouse Trois", gender: "FEMALE" }],
          ])
        }
        onSwitchSpouse={onSwitchSpouse}
      />,
    );
    // Premier clic : ouvre le menu, ne bascule pas encore.
    await user.click(screen.getByTestId("genealogy-switch-spouse"));
    expect(onSwitchSpouse).not.toHaveBeenCalled();
    const menu = screen.getByTestId("genealogy-switch-spouse-menu");
    expect(menu).toHaveTextContent("Épouse Deux");
    expect(menu).toHaveTextContent("Épouse Trois");

    // Choisir la seconde bascule bien sur elle, pas automatiquement la première.
    await user.click(screen.getByRole("menuitem", { name: "Épouse Trois" }));
    expect(onSwitchSpouse).toHaveBeenCalledWith("pa", "epouse3");
    expect(screen.queryByTestId("genealogy-switch-spouse-menu")).not.toBeInTheDocument();
  });

  it("ferme le menu de conjoints sans basculer en cliquant en dehors", async () => {
    const user = userEvent.setup();
    const onSwitchSpouse = vi.fn();
    render(
      <div>
        <button type="button">Ailleurs</button>
        <GenealogyTree
          forest={forestWith({})}
          spouseAlternatives={{ pa: ["epouse2", "epouse3"] }}
          onSwitchSpouse={onSwitchSpouse}
        />
      </div>,
    );
    await user.click(screen.getByTestId("genealogy-switch-spouse"));
    expect(screen.getByTestId("genealogy-switch-spouse-menu")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ailleurs" }));
    expect(screen.queryByTestId("genealogy-switch-spouse-menu")).not.toBeInTheDocument();
    expect(onSwitchSpouse).not.toHaveBeenCalled();
  });

  it("n'affiche aucun bouton de bascule fratrie sans éligibilité", () => {
    render(<GenealogyTree forest={forestWith({})} onToggleVisibility={vi.fn()} />);
    expect(screen.queryByTestId("genealogy-toggle-siblings")).not.toBeInTheDocument();
  });

  it("affiche le bouton unique « Afficher les parents » sur toute personne dès que la bascule est fournie", () => {
    render(
      <GenealogyTree
        forest={forestWith({})}
        hasParents={new Set(["pa"])}
        onToggleVisibility={vi.fn()}
      />,
    );
    const paCell = screen.getByRole("link", { name: /Pa/ }).closest(".genealogy-person-cell")!;
    const maCell = screen.getByRole("link", { name: /Ma/ }).closest(".genealogy-person-cell")!;
    expect(paCell.querySelector('[data-testid="genealogy-toggle-parents"]')).not.toBeNull();
    expect(maCell.querySelector('[data-testid="genealogy-toggle-parents"]')).not.toBeNull();
  });

  it("appelle onToggleVisibility avec la personne et le sens au clic", async () => {
    const user = userEvent.setup();
    const onToggleVisibility = vi.fn();
    render(
      <GenealogyTree
        forest={forestWith({})}
        hasParents={new Set(["pa"])}
        onToggleVisibility={onToggleVisibility}
      />,
    );
    const paCell = screen
      .getByRole("link", { name: /Pa/ })
      .closest(".genealogy-person-cell") as HTMLElement;
    await user.click(within(paCell).getByTestId("genealogy-toggle-parents"));
    expect(onToggleVisibility).toHaveBeenCalledWith("pa", "parents");
  });

  it("n'affiche le bouton fratrie que sur le premier enfant du groupe", () => {
    render(
      <GenealogyTree
        forest={[
          {
            key: "pa,ma",
            adults: [
              { id: "pa", slug: "pa", displayForm: "Pa", gender: "MALE" },
              { id: "ma", slug: "ma", displayForm: "Ma", gender: "FEMALE" },
            ],
            parents: [],
            children: [
              { kind: "leaf", person: { id: "k1", slug: "k1", displayForm: "K1", gender: "UNKNOWN" } },
              { kind: "leaf", person: { id: "k2", slug: "k2", displayForm: "K2", gender: "UNKNOWN" } },
            ],
          },
        ]}
        siblingGroups={{ k1: ["k1", "k2"], k2: ["k1", "k2"] }}
        onToggleVisibility={vi.fn()}
      />,
    );
    const k1Cell = screen.getByRole("link", { name: /K1/ }).closest(".genealogy-person-cell")!;
    const k2Cell = screen.getByRole("link", { name: /K2/ }).closest(".genealogy-person-cell")!;
    expect(k1Cell.querySelector('[data-testid="genealogy-toggle-siblings"]')).not.toBeNull();
    expect(k2Cell.querySelector('[data-testid="genealogy-toggle-siblings"]')).toBeNull();
  });

  it("place le bouton fratrie du côté extérieur du couple, jamais sur le lien d'union", () => {
    // k1 (premier de la fratrie, bouton éligible) fonde sa propre famille
    // avec k1sp : k1 a un frère/une sœur (k2) uniquement à sa DROITE dans la
    // fratrie de "pa,ma" — le moteur de layout oriente donc k1 (lien de sang
    // avec cette fratrie) vers la droite au sein de son propre couple
    // (`orderAdults`), pour que k1sp (son conjoint, sans rapport avec cette
    // fratrie) ne se retrouve pas coincé entre k1 et k2. k1 devient donc le
    // membre DROIT du couple "k1,k1sp" : le bouton fratrie doit aller à
    // DROITE (extérieur, côté k2), pas à gauche où il atterrirait sur le
    // lien d'union vers k1sp.
    render(
      <GenealogyTree
        forest={[
          {
            key: "pa,ma",
            adults: [
              { id: "pa", slug: "pa", displayForm: "Pa", gender: "MALE" },
              { id: "ma", slug: "ma", displayForm: "Ma", gender: "FEMALE" },
            ],
            parents: [],
            children: [
              {
                kind: "family",
                person: { id: "k1", slug: "k1", displayForm: "K1", gender: "UNKNOWN" },
                family: {
                  key: "k1,k1sp",
                  adults: [
                    { id: "k1", slug: "k1", displayForm: "K1", gender: "UNKNOWN" },
                    { id: "k1sp", slug: "k1sp", displayForm: "K1sp", gender: "UNKNOWN" },
                  ],
                  parents: [],
                  children: [],
                },
              },
              { kind: "leaf", person: { id: "k2", slug: "k2", displayForm: "K2", gender: "UNKNOWN" } },
            ],
          },
        ]}
        siblingGroups={{ k1: ["k1", "k2"], k2: ["k1", "k2"] }}
        onToggleVisibility={vi.fn()}
      />,
    );
    const toggle = screen.getByTestId("genealogy-toggle-siblings");
    expect(toggle).toHaveClass("genealogy-toggle-siblings-right");
    expect(toggle).not.toHaveClass("genealogy-toggle-siblings-left");
  });

  it("bascule l'icône et le libellé du bouton d'affichage selon l'état masqué/affiché", () => {
    const { rerender } = render(
      <GenealogyTree
        forest={forestWith({})}
        hasParents={new Set(["pa"])}
        hiddenParentsFor={new Set()}
        onToggleVisibility={vi.fn()}
      />,
    );
    // Visible : bouton "masquer", chevron vers le bas (replie dans la fiche).
    const paCell = () =>
      screen.getByRole("link", { name: /Pa/ }).closest(".genealogy-person-cell") as HTMLElement;
    let toggle = within(paCell()).getByTestId("genealogy-toggle-parents");
    expect(toggle).toHaveAttribute("aria-label", "Masquer les parents");
    expect(toggle.querySelector(".lucide-chevron-down")).not.toBeNull();

    rerender(
      <GenealogyTree
        forest={forestWith({})}
        hasParents={new Set(["pa"])}
        hiddenParentsFor={new Set(["pa"])}
        onToggleVisibility={vi.fn()}
      />,
    );
    // Masqué : bouton "afficher", chevron vers le haut (les parents
    // apparaîtront au-dessus).
    toggle = within(paCell()).getByTestId("genealogy-toggle-parents");
    expect(toggle).toHaveAttribute("aria-label", "Afficher les parents");
    expect(toggle.querySelector(".lucide-chevron-up")).not.toBeNull();
  });

  it("oriente le chevron fratrie vers l'extérieur pour afficher, l'intérieur pour masquer", () => {
    const { rerender } = render(
      <GenealogyTree
        forest={[
          {
            key: "pa,ma",
            adults: [
              { id: "pa", slug: "pa", displayForm: "Pa", gender: "MALE" },
              { id: "ma", slug: "ma", displayForm: "Ma", gender: "FEMALE" },
            ],
            parents: [],
            children: [
              { kind: "leaf", person: { id: "k1", slug: "k1", displayForm: "K1", gender: "UNKNOWN" } },
              { kind: "leaf", person: { id: "k2", slug: "k2", displayForm: "K2", gender: "UNKNOWN" } },
            ],
          },
        ]}
        siblingGroups={{ k1: ["k1", "k2"], k2: ["k1", "k2"] }}
        hiddenSiblingsFor={new Set()}
        onToggleVisibility={vi.fn()}
      />,
    );
    // k1 n'a pas de conjoint affiché ici : côté par défaut = droite. Visible
    // → chevron vers l'intérieur (gauche) pour masquer.
    let toggle = screen.getByTestId("genealogy-toggle-siblings");
    expect(toggle.querySelector(".lucide-chevron-left")).not.toBeNull();

    rerender(
      <GenealogyTree
        forest={[
          {
            key: "pa,ma",
            adults: [
              { id: "pa", slug: "pa", displayForm: "Pa", gender: "MALE" },
              { id: "ma", slug: "ma", displayForm: "Ma", gender: "FEMALE" },
            ],
            parents: [],
            children: [
              { kind: "leaf", person: { id: "k1", slug: "k1", displayForm: "K1", gender: "UNKNOWN" } },
              { kind: "leaf", person: { id: "k2", slug: "k2", displayForm: "K2", gender: "UNKNOWN" } },
            ],
          },
        ]}
        siblingGroups={{ k1: ["k1", "k2"], k2: ["k1", "k2"] }}
        hiddenSiblingsFor={new Set(["k1"])}
        onToggleVisibility={vi.fn()}
      />,
    );
    // Masqué → chevron vers l'extérieur (droite) pour afficher.
    toggle = screen.getByTestId("genealogy-toggle-siblings");
    expect(toggle.querySelector(".lucide-chevron-right")).not.toBeNull();
  });

  it("marque la personne centrale d'un discriminant visuel, sans polluer le nom accessible du lien", () => {
    render(<GenealogyTree forest={forestWith({})} centerId="pa" />);

    const paLink = screen.getByRole("link", { name: "Pa" });
    expect(paLink).toHaveClass("genealogy-person-box-center");
    expect(
      paLink.querySelector('[data-testid="genealogy-person-center-badge"]'),
    ).not.toBeNull();

    // Ma n'est pas la personne centrale : ni classe, ni badge.
    const maLink = screen.getByRole("link", { name: "Ma" });
    expect(maLink).not.toHaveClass("genealogy-person-box-center");
    expect(
      maLink.querySelector('[data-testid="genealogy-person-center-badge"]'),
    ).toBeNull();
  });

  it("n'affiche aucun discriminant sans centerId fourni", () => {
    render(<GenealogyTree forest={forestWith({})} />);
    expect(screen.queryByTestId("genealogy-person-center-badge")).not.toBeInTheDocument();
  });
});