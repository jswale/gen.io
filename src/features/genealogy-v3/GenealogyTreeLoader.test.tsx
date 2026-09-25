/* eslint-disable @typescript-eslint/no-explicit-any */
// Tests du fork "v3" — se concentrent sur les règles de comportement issues
// de la v2 (docs/ancestry-tree-rendering-rules.md) qui DIFFÈRENT du moteur
// existant : bascule parents+fratrie couplée, restriction à la lignée de
// sang, changement de pivot avec fil d'Ariane. Le reste du comportement
// (chargement progressif, ajout de personne, etc.) est déjà couvert par
// `genealogy/GenealogyTreeLoader.test.tsx` sur le moteur non modifié dont
// celui-ci est un fork — pas re-testé ici.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  GenealogyTreeLoader,
  type GenealogyNeighborhoodPayload,
} from "@/features/genealogy-v3/GenealogyTreeLoader";

vi.mock("@xyflow/react", () => ({
  ReactFlow: ({ nodes, edges, nodeTypes }: any) => {
    const PersonNode = nodeTypes.person;
    return (
      <div data-testid="reactflow">
        {nodes.map((node: any) => (
          <PersonNode key={node.id} id={node.id} data={node.data} />
        ))}
        <span data-testid="flow-node-count">{nodes.length}</span>
        <span data-testid="flow-edge-count">{edges.length}</span>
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

// Pivot ("center") marié à "spouse" (UNION), enfant de "parent" (avec
// "sibling", qui partage ce même parent) — "spouse" n'a, elle, aucun parent
// connu en base : sert à vérifier qu'elle ne reçoit jamais la bascule
// "Afficher les parents", contrairement à ce que ferait le moteur existant
// (n'importe qui sans parent connu y a droit). "center" et "spouse" ont en
// plus un enfant commun ("child") — régression : un parcours non orienté
// des relations PARENT_CHILD remonterait par erreur de "child" vers SES
// DEUX parents, incluant "spouse" dans la lignée de sang alors qu'il n'y
// est relié que par ce co-parentage, jamais par le sang.
const initial: GenealogyNeighborhoodPayload = {
  centerId: "center",
  persons: [
    { id: "center", slug: "center", displayForm: "Center", gender: "MALE" },
    { id: "spouse", slug: "spouse", displayForm: "Spouse", gender: "FEMALE" },
    { id: "parent", slug: "parent", displayForm: "Parent", gender: "FEMALE" },
    { id: "sibling", slug: "sibling", displayForm: "Sibling", gender: "MALE" },
    { id: "child", slug: "child", displayForm: "Child", gender: "FEMALE" },
  ],
  relations: [
    {
      id: "union1",
      type: "UNION",
      participations: [
        { personId: "center", role: "SPOUSE" },
        { personId: "spouse", role: "SPOUSE" },
      ],
    },
    {
      id: "r1",
      type: "PARENT_CHILD",
      participations: [
        { personId: "parent", role: "PARENT" },
        { personId: "center", role: "CHILD" },
      ],
    },
    {
      id: "r2",
      type: "PARENT_CHILD",
      participations: [
        { personId: "parent", role: "PARENT" },
        { personId: "sibling", role: "CHILD" },
      ],
    },
    {
      id: "r3",
      type: "PARENT_CHILD",
      participations: [
        { personId: "center", role: "PARENT" },
        { personId: "spouse", role: "PARENT" },
        { personId: "child", role: "CHILD" },
      ],
    },
  ],
  boundary: {
    center: { hasMoreAncestors: false, hasMoreDescendants: false },
    spouse: { hasMoreAncestors: false, hasMoreDescendants: false },
    parent: { hasMoreAncestors: true, hasMoreDescendants: false },
    sibling: { hasMoreAncestors: false, hasMoreDescendants: false },
    child: { hasMoreAncestors: false, hasMoreDescendants: false },
  },
  totalPersons: 5,
};

const twoSpouses: GenealogyNeighborhoodPayload = {
  centerId: "center",
  persons: [
    { id: "center", slug: "center", displayForm: "Center", gender: "MALE" },
    { id: "wifeA", slug: "wife-a", displayForm: "WifeA", gender: "FEMALE" },
    { id: "wifeB", slug: "wife-b", displayForm: "WifeB", gender: "FEMALE" },
  ],
  relations: [
    {
      id: "uA",
      type: "UNION",
      participations: [
        { personId: "center", role: "SPOUSE" },
        { personId: "wifeA", role: "SPOUSE" },
      ],
    },
    {
      id: "uB",
      type: "UNION",
      participations: [
        { personId: "center", role: "SPOUSE" },
        { personId: "wifeB", role: "SPOUSE" },
      ],
    },
  ],
  boundary: {
    center: { hasMoreAncestors: false, hasMoreDescendants: false },
    wifeA: { hasMoreAncestors: false, hasMoreDescendants: false },
    wifeB: { hasMoreAncestors: false, hasMoreDescendants: false },
  },
  totalPersons: 3,
};

describe("GenealogyTreeLoader (v3)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("mémorise le conjoint choisi et le restaure au rechargement", async () => {
    const user = userEvent.setup();
    const props = { treeId: "tree-1", treeSlug: "tree-1", treeName: "Test", generations: 3, initial: twoSpouses };
    const first = render(<GenealogyTreeLoader {...props} />);
    const before = screen.queryByText("WifeA") ? "WifeA" : "WifeB";
    const other = before === "WifeA" ? "WifeB" : "WifeA";
    await user.click(screen.getByTestId("genealogy-switch-spouse"));
    await user.click(within(screen.getByTestId("genealogy-switch-spouse-menu")).getByText(other));
    expect(screen.queryByText(other)).toBeInTheDocument();
    first.unmount();

    render(<GenealogyTreeLoader {...props} />);
    await waitFor(() => expect(screen.queryByText(before)).not.toBeInTheDocument());
    expect(screen.getByText(other)).toBeInTheDocument();
  });

  it("ne propose jamais la bascule parents à un conjoint, même sans aucun parent connu ni via un enfant commun", () => {
    render(<GenealogyTreeLoader treeId="tree-1" treeSlug="tree-1" treeName="Test" generations={3} initial={initial} />);

    // "spouse" n'a aucun parent connu ET partage un enfant ("child") avec le
    // pivot — deux façons dont un parcours naïf pourrait à tort l'inclure
    // dans la lignée de sang (voir commentaire de `initial`).
    const spouseCell = screen.getByText("Spouse").closest(".genealogy-person-cell") as HTMLElement;
    expect(within(spouseCell).queryByTestId("genealogy-toggle-parents")).not.toBeInTheDocument();

    // Le pivot lui-même, ascendant par le sang de lui-même, garde le bouton
    // (a un parent connu ET a fondé sa propre famille avec "spouse").
    const centerCell = screen.getByText("Center").closest(".genealogy-person-cell") as HTMLElement;
    expect(within(centerCell).getByTestId("genealogy-toggle-parents")).toBeInTheDocument();
  });

  it("ne rend jamais de bascule fratrie indépendante (fusionnée dans la bascule parents)", () => {
    render(<GenealogyTreeLoader treeId="tree-1" treeSlug="tree-1" treeName="Test" generations={3} initial={initial} />);
    expect(screen.queryByTestId("genealogy-toggle-siblings")).not.toBeInTheDocument();
  });

  it("ne propose 'Afficher son arbre généalogique' que pour un conjoint (jamais sur le pivot ni sur un ascendant par le sang)", () => {
    render(<GenealogyTreeLoader treeId="tree-1" treeSlug="tree-1" treeName="Test" generations={3} initial={initial} />);

    // Le pivot lui-même : son arbre est par définition déjà affiché.
    const centerCell = screen.getByText("Center").closest(".genealogy-person-cell") as HTMLElement;
    expect(within(centerCell).queryByTestId("genealogy-switch-pivot")).not.toBeInTheDocument();

    // "parent", ascendant par le sang du pivot : a déjà son propre bouton
    // parents/fratrie pour déplier ses ascendants sur place — le raccourci
    // serait redondant (voir docs/ancestry-tree-rendering-rules.md, section 1,
    // cas Elizabeth of York).
    const parentCell = screen.getByText("Parent").closest(".genealogy-person-cell") as HTMLElement;
    expect(within(parentCell).queryByTestId("genealogy-switch-pivot")).not.toBeInTheDocument();

    // "sibling", fratrie par le sang : même raison.
    const siblingCell = screen.getByText("Sibling").closest(".genealogy-person-cell") as HTMLElement;
    expect(within(siblingCell).queryByTestId("genealogy-switch-pivot")).not.toBeInTheDocument();

    // "spouse", hors lignée de sang : seul moyen d'explorer ses propres
    // ascendants, le bouton reste présent.
    const spouseCell = screen.getByText("Spouse").closest(".genealogy-person-cell") as HTMLElement;
    expect(within(spouseCell).getByTestId("genealogy-switch-pivot")).toBeInTheDocument();
  });

  it("change de pivot au clic et recharge un voisinage borné centré sur la nouvelle personne", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        centerId: "spouse",
        persons: [
          { id: "spouse", slug: "spouse", displayForm: "Spouse", gender: "FEMALE" },
          { id: "spouseParent", slug: "spouse-parent", displayForm: "SpouseParent", gender: "MALE" },
        ],
        relations: [
          {
            id: "r3",
            type: "PARENT_CHILD",
            participations: [
              { personId: "spouseParent", role: "PARENT" },
              { personId: "spouse", role: "CHILD" },
            ],
          },
        ],
        boundary: {
          spouse: { hasMoreAncestors: false, hasMoreDescendants: false },
          spouseParent: { hasMoreAncestors: false, hasMoreDescendants: false },
        },
        totalPersons: 2,
      }),
    } satisfies Partial<Response>);
    vi.stubGlobal("fetch", fetchMock);

    render(<GenealogyTreeLoader treeId="tree-1" treeSlug="tree-1" treeName="Test" generations={3} initial={initial} />);

    const spouseCell = screen.getByText("Spouse").closest(".genealogy-person-cell") as HTMLElement;
    await user.click(within(spouseCell).getByTestId("genealogy-switch-pivot"));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/trees/tree-1/genealogy?personId=spouse&up=2&down=2",
    );
    // Remplace tout l'état accumulé : "sibling" (relié à l'ancien pivot,
    // absent de la réponse) disparaît, "spouseParent" (nouveau) apparaît.
    await waitFor(() => {
      expect(screen.queryByText("Sibling")).not.toBeInTheDocument();
    });
    expect(screen.getByText("SpouseParent")).toBeInTheDocument();
    // Fil d'Ariane : ancien pivot puis nouveau.
    const breadcrumb = screen.getByTestId("genealogy-pivot-breadcrumb");
    expect(within(breadcrumb).getByText("Center")).toBeInTheDocument();
    expect(within(breadcrumb).getByText("Spouse")).toBeInTheDocument();
  });
});
