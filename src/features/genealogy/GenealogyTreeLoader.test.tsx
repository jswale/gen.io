/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  GenealogyTreeLoader,
  mergeBoundary,
  type GenealogyNeighborhoodPayload,
} from "@/features/genealogy/GenealogyTreeLoader";
import { LocaleProvider } from "@/i18n/locale-context";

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

const initial: GenealogyNeighborhoodPayload = {
  centerId: "center",
  persons: [
    { id: "center", slug: "center", displayForm: "Center", gender: "MALE" },
    { id: "parent", slug: "parent", displayForm: "Parent", gender: "FEMALE" },
  ],
  relations: [
    {
      id: "r1",
      type: "PARENT_CHILD",
      participations: [
        { personId: "parent", role: "PARENT" },
        { personId: "center", role: "CHILD" },
      ],
    },
  ],
  boundary: {
    center: { hasMoreAncestors: false, hasMoreDescendants: true },
    parent: { hasMoreAncestors: true, hasMoreDescendants: false },
  },
  totalPersons: 5,
};

describe("GenealogyTreeLoader", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("affiche la fenêtre initiale reçue du serveur", () => {
    render(<GenealogyTreeLoader treeId="tree-1" initial={initial} />);
    expect(screen.getByTestId("flow-node-count")).toHaveTextContent("2");
    // "parent" a des ascendants restant à charger (hasMoreAncestors) : le
    // bouton unique « Afficher les parents » est présent sur sa fiche.
    const parentCell = screen.getByText("Parent").closest(".genealogy-person-cell") as HTMLElement;
    expect(within(parentCell).getByTestId("genealogy-toggle-parents")).toBeInTheDocument();
  });

  it("étend l'arbre au clic et fusionne les nouvelles personnes", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        centerId: "parent",
        persons: [
          { id: "parent", slug: "parent", displayForm: "Parent", gender: "FEMALE" },
          { id: "grandparent", slug: "grandparent", displayForm: "Grandparent", gender: "MALE" },
        ],
        relations: [
          {
            id: "r2",
            type: "PARENT_CHILD",
            participations: [
              { personId: "grandparent", role: "PARENT" },
              { personId: "parent", role: "CHILD" },
            ],
          },
        ],
        boundary: {
          parent: { hasMoreAncestors: false, hasMoreDescendants: false },
          grandparent: { hasMoreAncestors: true, hasMoreDescendants: false },
        },
        totalPersons: 5,
      }),
    } satisfies Partial<Response>);
    vi.stubGlobal("fetch", fetchMock);

    render(<GenealogyTreeLoader treeId="tree-1" initial={initial} />);

    const parentCell = screen.getByText("Parent").closest(".genealogy-person-cell") as HTMLElement;
    await user.click(within(parentCell).getByTestId("genealogy-toggle-parents"));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/trees/tree-1/genealogy?personId=parent&up=2&down=0",
    );
    await waitFor(() => {
      expect(screen.getByTestId("flow-node-count")).toHaveTextContent("3");
    });
    expect(screen.getByRole("link", { name: /Grandparent/ })).toBeInTheDocument();
    // Le grand-parent nouvellement chargé a lui-même une frontière ascendante.
    const grandparentCell = screen
      .getByText("Grandparent")
      .closest(".genealogy-person-cell") as HTMLElement;
    expect(within(grandparentCell).getByTestId("genealogy-toggle-parents")).toBeInTheDocument();
  });

  it("affiche le bouton « Afficher tout » quand il reste des personnes non chargées", () => {
    render(<GenealogyTreeLoader treeId="tree-1" initial={initial} />);
    // 2 chargées sur 5 au total.
    expect(screen.getByTestId("genealogy-load-all")).toHaveTextContent("5");
  });

  it("masque le bouton « Afficher tout » quand tout est déjà chargé", () => {
    render(
      <GenealogyTreeLoader
        treeId="tree-1"
        initial={{ ...initial, totalPersons: initial.persons.length }}
      />,
    );
    expect(screen.queryByTestId("genealogy-load-all")).not.toBeInTheDocument();
  });

  it("« Afficher tout » remplace l'état par l'arbre complet et masque les icônes d'extension", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        centerId: null,
        persons: [
          { id: "center", slug: "center", displayForm: "Center", gender: "MALE" },
          { id: "parent", slug: "parent", displayForm: "Parent", gender: "FEMALE" },
          { id: "grandparent", slug: "grandparent", displayForm: "Grandparent", gender: "MALE" },
          { id: "child", slug: "child", displayForm: "Child", gender: "FEMALE" },
          { id: "grandchild", slug: "grandchild", displayForm: "Grandchild", gender: "MALE" },
        ],
        relations: [
          {
            id: "r-gp",
            type: "PARENT_CHILD",
            participations: [
              { personId: "grandparent", role: "PARENT" },
              { personId: "parent", role: "CHILD" },
            ],
          },
          {
            id: "r-p",
            type: "PARENT_CHILD",
            participations: [
              { personId: "parent", role: "PARENT" },
              { personId: "center", role: "CHILD" },
            ],
          },
          {
            id: "r-c",
            type: "PARENT_CHILD",
            participations: [
              { personId: "center", role: "PARENT" },
              { personId: "child", role: "CHILD" },
            ],
          },
          {
            id: "r-gc",
            type: "PARENT_CHILD",
            participations: [
              { personId: "child", role: "PARENT" },
              { personId: "grandchild", role: "CHILD" },
            ],
          },
        ],
        boundary: {
          center: { hasMoreAncestors: false, hasMoreDescendants: false },
          parent: { hasMoreAncestors: false, hasMoreDescendants: false },
          grandparent: { hasMoreAncestors: false, hasMoreDescendants: false },
          child: { hasMoreAncestors: false, hasMoreDescendants: false },
          grandchild: { hasMoreAncestors: false, hasMoreDescendants: false },
        },
        totalPersons: 5,
      }),
    } satisfies Partial<Response>);
    vi.stubGlobal("fetch", fetchMock);

    render(<GenealogyTreeLoader treeId="tree-1" initial={initial} />);
    await user.click(screen.getByTestId("genealogy-load-all"));

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/trees/tree-1/genealogy?all=1");
    await waitFor(() => {
      expect(screen.getByTestId("flow-node-count")).toHaveTextContent("5");
    });
    expect(screen.queryByTestId("genealogy-load-all")).not.toBeInTheDocument();
    expect(screen.queryByTestId("genealogy-expand-descendants")).not.toBeInTheDocument();
  });

  it("n'affiche qu'un seul conjoint à la fois, mais garde tous les enfants au clic de bascule", async () => {
    const user = userEvent.setup();
    const twoSpouses: GenealogyNeighborhoodPayload = {
      centerId: "ginette",
      persons: [
        { id: "ginette", slug: "ginette", displayForm: "Ginette", gender: "FEMALE" },
        { id: "mari1", slug: "mari1", displayForm: "Mari1", gender: "MALE" },
        { id: "mari2", slug: "mari2", displayForm: "Mari2", gender: "MALE" },
        { id: "enfant1", slug: "enfant1", displayForm: "Enfant1", gender: "UNKNOWN" },
        { id: "enfant2", slug: "enfant2", displayForm: "Enfant2", gender: "UNKNOWN" },
      ],
      relations: [
        { id: "u1", type: "UNION", participations: [
          { personId: "ginette", role: "SPOUSE" },
          { personId: "mari1", role: "SPOUSE" },
        ] },
        { id: "u2", type: "UNION", participations: [
          { personId: "ginette", role: "SPOUSE" },
          { personId: "mari2", role: "SPOUSE" },
        ] },
        { id: "pc1", type: "PARENT_CHILD", participations: [
          { personId: "ginette", role: "PARENT" },
          { personId: "mari1", role: "PARENT" },
          { personId: "enfant1", role: "CHILD" },
        ] },
        { id: "pc2", type: "PARENT_CHILD", participations: [
          { personId: "ginette", role: "PARENT" },
          { personId: "mari2", role: "PARENT" },
          { personId: "enfant2", role: "CHILD" },
        ] },
      ],
      boundary: {
        ginette: { hasMoreAncestors: false, hasMoreDescendants: false },
        mari1: { hasMoreAncestors: false, hasMoreDescendants: false },
        mari2: { hasMoreAncestors: false, hasMoreDescendants: false },
        enfant1: { hasMoreAncestors: false, hasMoreDescendants: false },
        enfant2: { hasMoreAncestors: false, hasMoreDescendants: false },
      },
      totalPersons: 5,
    };

    render(<GenealogyTreeLoader treeId="tree-1" initial={twoSpouses} />);

    // Un seul mari affiché au départ (jamais les deux en même temps), mais
    // les enfants des DEUX unions sont déjà tous visibles (demande
    // utilisateur : ne jamais perdre d'enfant selon le conjoint affiché).
    expect(screen.getByTestId("flow-node-count")).toHaveTextContent("4");
    expect(screen.getByRole("link", { name: /Enfant1/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Enfant2/ })).toBeInTheDocument();
    const shownFirst = screen.queryByRole("link", { name: /Mari1/ })
      ? "Mari1"
      : "Mari2";
    expect(screen.getByRole("link", { name: new RegExp(shownFirst) })).toBeInTheDocument();

    await user.click(screen.getByTestId("genealogy-switch-spouse"));

    // Bascule : toujours 4 nœuds (les deux enfants restent), seul le bloc du
    // conjoint change.
    expect(screen.getByTestId("flow-node-count")).toHaveTextContent("4");
    expect(screen.getByRole("link", { name: /Enfant1/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Enfant2/ })).toBeInTheDocument();
    const shownSecond = shownFirst === "Mari1" ? "Mari2" : "Mari1";
    expect(screen.getByRole("link", { name: new RegExp(shownSecond) })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: new RegExp(shownFirst) })).not.toBeInTheDocument();
  });

  it("cache/affiche les parents déjà chargés au clic, sans requête réseau", async () => {
    // Le bouton unique « Afficher les parents » est désormais présent sur
    // toute personne (voir `PersonBlock`) mais ne bascule un affichage déjà
    // chargé, sans requête réseau, que pour une personne ayant elle-même
    // fondé une famille (le lien vers ses ascendants est alors un renvoi
    // détachable) — ici « dad », entre son propre parent (grandpa) et son
    // enfant (kid) : c'est celui-là qu'on vérifie ici.
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const threeGenerations: GenealogyNeighborhoodPayload = {
      centerId: "dad",
      persons: [
        { id: "grandpa", slug: "grandpa", displayForm: "Grandpa", gender: "MALE" },
        { id: "dad", slug: "dad", displayForm: "Dad", gender: "MALE" },
        { id: "kid", slug: "kid", displayForm: "Kid", gender: "UNKNOWN" },
      ],
      relations: [
        { id: "r1", type: "PARENT_CHILD", participations: [
          { personId: "grandpa", role: "PARENT" },
          { personId: "dad", role: "CHILD" },
        ] },
        { id: "r2", type: "PARENT_CHILD", participations: [
          { personId: "dad", role: "PARENT" },
          { personId: "kid", role: "CHILD" },
        ] },
      ],
      boundary: {
        grandpa: { hasMoreAncestors: false, hasMoreDescendants: false },
        dad: { hasMoreAncestors: false, hasMoreDescendants: false },
        kid: { hasMoreAncestors: false, hasMoreDescendants: false },
      },
      totalPersons: 3,
    };

    render(<GenealogyTreeLoader treeId="tree-1" initial={threeGenerations} />);
    expect(screen.getByTestId("flow-node-count")).toHaveTextContent("3");

    const dadCell = () =>
      screen.getByRole("link", { name: /Dad/ }).closest(".genealogy-person-cell") as HTMLElement;
    await user.click(within(dadCell()).getByTestId("genealogy-toggle-parents"));
    expect(screen.getByTestId("flow-node-count")).toHaveTextContent("2");
    expect(screen.queryByRole("link", { name: /Grandpa/ })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(within(dadCell()).getByTestId("genealogy-toggle-parents"));
    expect(screen.getByTestId("flow-node-count")).toHaveTextContent("3");
    expect(screen.getByRole("link", { name: /Grandpa/ })).toBeInTheDocument();
  });

  it("cache les parents du conjoint quand on réaffiche ceux de l'autre, pour éviter la collision des deux ascendances", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const couple: GenealogyNeighborhoodPayload = {
      centerId: "jonathan",
      persons: [
        { id: "jonathan", slug: "jonathan", displayForm: "Jonathan", gender: "MALE" },
        { id: "claire", slug: "claire", displayForm: "Claire", gender: "FEMALE" },
        { id: "gpJ", slug: "gpj", displayForm: "GrandpaJ", gender: "MALE" },
        { id: "gmJ", slug: "gmj", displayForm: "GrandmaJ", gender: "FEMALE" },
        { id: "gpC", slug: "gpc", displayForm: "GrandpaC", gender: "MALE" },
        { id: "gmC", slug: "gmc", displayForm: "GrandmaC", gender: "FEMALE" },
      ],
      relations: [
        { id: "u1", type: "UNION", participations: [
          { personId: "jonathan", role: "SPOUSE" },
          { personId: "claire", role: "SPOUSE" },
        ] },
        { id: "r1", type: "PARENT_CHILD", participations: [
          { personId: "gpJ", role: "PARENT" },
          { personId: "gmJ", role: "PARENT" },
          { personId: "jonathan", role: "CHILD" },
        ] },
        { id: "r2", type: "PARENT_CHILD", participations: [
          { personId: "gpC", role: "PARENT" },
          { personId: "gmC", role: "PARENT" },
          { personId: "claire", role: "CHILD" },
        ] },
      ],
      boundary: {
        jonathan: { hasMoreAncestors: false, hasMoreDescendants: false },
        claire: { hasMoreAncestors: false, hasMoreDescendants: false },
        gpJ: { hasMoreAncestors: false, hasMoreDescendants: false },
        gmJ: { hasMoreAncestors: false, hasMoreDescendants: false },
        gpC: { hasMoreAncestors: false, hasMoreDescendants: false },
        gmC: { hasMoreAncestors: false, hasMoreDescendants: false },
      },
      totalPersons: 6,
    };

    render(<GenealogyTreeLoader treeId="tree-1" initial={couple} />);
    // Les deux ascendances sont affichées par défaut.
    expect(screen.getByTestId("flow-node-count")).toHaveTextContent("6");

    const claireCell = screen.getByText("Claire").closest(".genealogy-person-cell") as HTMLElement;

    // Cache les parents de Claire (état de départ du scénario : un seul
    // côté affiché avant de le réafficher).
    await user.click(within(claireCell).getByTestId("genealogy-toggle-parents"));
    expect(screen.getByTestId("flow-node-count")).toHaveTextContent("4");
    expect(screen.queryByText("GrandpaC")).not.toBeInTheDocument();
    expect(screen.getByText("GrandpaJ")).toBeInTheDocument();

    // Réaffiche les parents de Claire : ceux de Jonathan (déjà affichés)
    // doivent alors se cacher pour éviter que les deux troncs se croisent.
    await user.click(within(claireCell).getByTestId("genealogy-toggle-parents"));
    expect(screen.getByTestId("flow-node-count")).toHaveTextContent("4");
    expect(screen.getByText("GrandpaC")).toBeInTheDocument();
    expect(screen.queryByText("GrandpaJ")).not.toBeInTheDocument();
  });

  it("ouvre le popup détail au clic sur une fiche et ajoute un conjoint sans recharger la page", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn((url: unknown, init?: { method?: string }) => {
      const href = String(url);
      const method = init?.method ?? "GET";
      if (href.endsWith("/api/v1/persons/center") && method === "GET") {
        return Promise.resolve({ ok: true, json: async () => ({ person: { living: true } }) });
      }
      if (href.endsWith("/api/v1/trees/tree-1/spouse") && method === "POST") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            spouse: {
              id: "newspouse",
              slug: "nouvelle-personne",
              gender: "FEMALE",
              name: {
                givenNames: ["Nouvelle"],
                surnameParts: ["Personne"],
                displayForm: "Nouvelle Personne",
              },
            },
            relation: {
              id: "u-new",
              type: "UNION",
              participations: [
                { personId: "center", role: "SPOUSE" },
                { personId: "newspouse", role: "SPOUSE" },
              ],
            },
          }),
        });
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LocaleProvider locale="fr">
        <GenealogyTreeLoader treeId="tree-1" initial={initial} />
      </LocaleProvider>,
    );

    await user.click(screen.getByRole("link", { name: "Center" }));
    expect(await screen.findByTestId("person-popup")).toBeInTheDocument();
    expect(screen.getByTestId("person-popup-profile-link")).toHaveAttribute(
      "href",
      "/people/center",
    );

    await user.click(screen.getByTestId("person-popup-add-menu-btn"));
    await user.click(screen.getByTestId("person-popup-add-spouse"));
    await user.type(screen.getByTestId("quick-add-given"), "Nouvelle");
    await user.type(screen.getByTestId("quick-add-surname"), "Personne");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => {
      expect(screen.queryByTestId("person-popup")).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("flow-node-count")).toHaveTextContent("3");
    expect(screen.getByText("Nouvelle")).toBeInTheDocument();
  });

  it("permet de définir une autre personne comme centrale depuis le popup, visible immédiatement", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn((url: unknown, init?: { method?: string }) => {
      const href = String(url);
      const method = init?.method ?? "GET";
      if (href.endsWith("/api/v1/persons/parent") && method === "GET") {
        return Promise.resolve({ ok: true, json: async () => ({ person: { living: true } }) });
      }
      if (href.endsWith("/api/v1/trees/tree-1/root-person") && method === "POST") {
        return Promise.resolve({ ok: true, json: async () => ({ ok: true, rootPersonId: "parent" }) });
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LocaleProvider locale="fr">
        <GenealogyTreeLoader treeId="tree-1" initial={initial} />
      </LocaleProvider>,
    );

    // "center" est la personne centrale de départ (initial.centerId) :
    // l'étoile est pleine et désactivée.
    await user.click(screen.getByRole("link", { name: "Center" }));
    expect(await screen.findByTestId("person-popup")).toBeInTheDocument();
    expect(screen.getByTestId("person-popup-set-center")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("person-popup-set-center")).toBeDisabled();
    await user.click(screen.getByTestId("person-popup-close"));

    // "parent" n'est pas centrale : l'étoile est vide et cliquable.
    await user.click(screen.getByRole("link", { name: "Parent" }));
    expect(await screen.findByTestId("person-popup")).toBeInTheDocument();
    expect(screen.getByTestId("person-popup-set-center")).toHaveAttribute("aria-pressed", "false");
    await user.click(screen.getByTestId("person-popup-set-center"));

    await waitFor(() => {
      expect(screen.getByTestId("person-popup-set-center")).toHaveAttribute("aria-pressed", "true");
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/trees/tree-1/root-person",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ personId: "parent" }),
      }),
    );
    await user.click(screen.getByTestId("person-popup-close"));

    // "center" n'est plus centrale, désormais.
    await user.click(screen.getByRole("link", { name: "Center" }));
    expect(await screen.findByTestId("person-popup")).toBeInTheDocument();
    expect(screen.getByTestId("person-popup-set-center")).toHaveAttribute("aria-pressed", "false");
  });
});

describe("mergeBoundary", () => {
  it("ne met à jour que le sens exploré pour une personne déjà connue", () => {
    const prev = {
      x: { hasMoreAncestors: true, hasMoreDescendants: true },
    };
    const incoming = {
      x: { hasMoreAncestors: false, hasMoreDescendants: true },
    };
    // Extension "ancestors" : seul hasMoreAncestors doit être repris de la
    // réponse ; hasMoreDescendants reste celui déjà connu, même si la
    // réponse (qui n'a pas exploré les descendants) le donnait à `true`.
    const merged = mergeBoundary(prev, incoming, "ancestors");
    expect(merged.x).toEqual({ hasMoreAncestors: false, hasMoreDescendants: true });
  });

  it("adopte les deux sens pour une personne nouvellement découverte", () => {
    const merged = mergeBoundary(
      {},
      { y: { hasMoreAncestors: true, hasMoreDescendants: true } },
      "descendants",
    );
    expect(merged.y).toEqual({ hasMoreAncestors: true, hasMoreDescendants: true });
  });
});
