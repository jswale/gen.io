import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NewTreeWizard } from "./NewTreeWizard";
import { LocaleProvider } from "@/i18n/locale-context";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

function renderWithLocale(ui: React.ReactNode) {
  return render(<LocaleProvider locale="fr">{ui}</LocaleProvider>);
}

describe("NewTreeWizard", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("affiche les trois boîtes souche, père et mère", () => {
    renderWithLocale(<NewTreeWizard />);
    const root = screen.getByTestId("slot-root");
    expect(root).toHaveTextContent("Personne souche");
    expect(root.className).toContain("tree-new-box-root");
    expect(screen.getByTestId("slot-father")).toHaveTextContent(
      "Ajouter le père",
    );
    expect(screen.getByTestId("slot-mother")).toHaveTextContent(
      "Ajouter la mère",
    );
  });

  it("permet de renseigner père et mère avant la souche (gating supprimé)", async () => {
    const user = userEvent.setup();
    renderWithLocale(<NewTreeWizard />);

    expect(screen.getByTestId("slot-father")).not.toHaveAttribute(
      "aria-disabled",
    );
    expect(screen.getByTestId("slot-mother")).not.toHaveAttribute(
      "aria-disabled",
    );

    await user.click(screen.getByTestId("slot-father"));
    expect(screen.getByTestId("draft-given")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await user.click(screen.getByTestId("slot-mother"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("crée les parents renseignés avec l'arbre en une seule requête", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          tree: { id: "tree-1", slug: "famille-dupont" },
          person: { id: "person-root" },
        }),
      })
      .mockResolvedValue({ ok: true, json: async () => ({}) });

    vi.stubGlobal("fetch", fetchMock);
    renderWithLocale(<NewTreeWizard />);

    await user.click(screen.getByTestId("slot-mother"));
    await user.type(screen.getByTestId("draft-given"), "Charlotte");
    await user.type(screen.getByTestId("draft-surname"), "Robert");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await user.click(screen.getByTestId("slot-father"));
    await user.type(screen.getByTestId("draft-given"), "Jean");
    await user.type(screen.getByTestId("draft-surname"), "Martin");
    await user.selectOptions(screen.getByTestId("draft-gender"), "MALE");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await user.click(screen.getByTestId("slot-root"));
    await user.type(screen.getByTestId("draft-given"), "Marie");
    await user.type(screen.getByTestId("draft-surname"), "Dupont");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/v1/trees",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            rootPerson: {
              name: { givenNames: ["Marie"], surnameParts: ["Dupont"] },
              gender: "UNKNOWN",
            },
            parents: {
              father: {
                name: { givenNames: ["Jean"], surnameParts: ["Martin"] },
                gender: "MALE",
              },
              mother: {
                name: { givenNames: ["Charlotte"], surnameParts: ["Robert"] },
                gender: "UNKNOWN",
              },
            },
          }),
        }),
      ),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining("/parents"),
      expect.anything(),
    );
  });

  it("affiche le trait de connexion entre la souche et les parents", () => {
    const { container } = renderWithLocale(<NewTreeWizard />);
    const connector = container.querySelector(".tree-new-connector");
    expect(connector).not.toBeNull();
    const children = container.querySelector(".tree-new-children");
    expect(children?.querySelector(".tree-new-box-child")).not.toBeNull();
  });

  it("affiche une icône sur la gauche de chaque boîte selon le sexe", () => {
    const { container } = renderWithLocale(<NewTreeWizard />);
    expect(container.querySelector(".tree-new-box-root .lucide-user")).not.toBeNull();
    expect(container.querySelector(".tree-new-box-child .lucide-mars")).not.toBeNull();
    expect(container.querySelector(".tree-new-box-child .lucide-venus")).not.toBeNull();
  });

  it("identifie les champs obligatoires dans la popup", async () => {
    const user = userEvent.setup();
    renderWithLocale(<NewTreeWizard />);
    await user.click(screen.getByTestId("slot-root"));

    expect(screen.getByTestId("draft-given")).toHaveAttribute("required");
    expect(screen.getByTestId("draft-surname")).toHaveAttribute("required");
    expect(screen.getByTestId("draft-gender")).not.toHaveAttribute("required");
    expect(screen.getByTestId("draft-birth-date")).not.toHaveAttribute("required");

    const asterisks = screen.getAllByText("*");
    expect(asterisks.length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText("champs obligatoires", { selector: ".tree-new-required-note" }),
    ).toBeInTheDocument();
  });

  it("crée l'arbre depuis la souche puis active le lien vers l'arbre", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          tree: { id: "tree-1", slug: "famille-dupont" },
          person: { id: "person-1" },
        }),
      })
      .mockResolvedValue({ ok: true, json: async () => ({}) });

    vi.stubGlobal("fetch", fetchMock);
    const { container } = renderWithLocale(<NewTreeWizard />);

    await user.click(screen.getByTestId("slot-root"));
    await user.type(screen.getByTestId("draft-given"), "Marie");
    await user.type(screen.getByTestId("draft-surname"), "Dupont");
    await user.selectOptions(screen.getByTestId("draft-gender"), "FEMALE");
    await user.type(screen.getByTestId("draft-birth-place"), "Paris");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() =>
      expect(screen.getByTestId("slot-root")).toHaveTextContent("Marie Dupont"),
    );
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Voir l'arbre" })).toHaveAttribute(
        "href",
        "/trees/famille-dupont",
      ),
    );

    expect(container.querySelector(".tree-new-box-root .lucide-venus")).not.toBeNull();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/trees",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          rootPerson: {
            name: { givenNames: ["Marie"], surnameParts: ["Dupont"] },
            gender: "FEMALE",
            birthPlace: "Paris",
          },
        }),
      }),
    );
  });

  it("affiche les champs de décès seulement quand le statut est « Décédé »", async () => {
    const user = userEvent.setup();
    renderWithLocale(<NewTreeWizard />);

    await user.click(screen.getByTestId("slot-root"));

    expect(screen.getByTestId("draft-status")).toBeInTheDocument();
    expect(screen.getByText("Statut")).toBeInTheDocument();
    expect(screen.queryByTestId("draft-death-date")).toBeNull();
    expect(screen.queryByTestId("draft-death-place")).toBeNull();

    await user.selectOptions(screen.getByTestId("draft-status"), "DECEASED");
    expect(screen.getByTestId("draft-death-date")).toBeInTheDocument();
    expect(screen.getByTestId("draft-death-place")).toBeInTheDocument();

    await user.selectOptions(screen.getByTestId("draft-status"), "LIVING");
    expect(screen.queryByTestId("draft-death-date")).toBeNull();
    expect(screen.queryByTestId("draft-death-place")).toBeNull();
  });

  it("envoie la date de décès au payload quand le statut est « Décédé »", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          tree: { id: "tree-1", slug: "famille-dupont" },
          person: { id: "person-1" },
        }),
      })
      .mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
    renderWithLocale(<NewTreeWizard />);

    await user.click(screen.getByTestId("slot-root"));
    await user.type(screen.getByTestId("draft-given"), "Marie");
    await user.type(screen.getByTestId("draft-surname"), "Dupont");
    await user.selectOptions(screen.getByTestId("draft-status"), "DECEASED");
    await user.type(screen.getByTestId("draft-death-date"), "1860");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() =>
      expect(screen.getByTestId("slot-root")).toHaveTextContent("Marie Dupont"),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/trees",
      expect.objectContaining({
        body: JSON.stringify({
          rootPerson: {
            name: { givenNames: ["Marie"], surnameParts: ["Dupont"] },
            gender: "UNKNOWN",
            deathDate: { start: { year: 1860 } },
          },
        }),
      }),
    );
  });

  it("n'envoie pas de données de décès sans statut « Décédé »", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          tree: { id: "tree-1", slug: "famille-dupont" },
          person: { id: "person-1" },
        }),
      })
      .mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
    renderWithLocale(<NewTreeWizard />);

    await user.click(screen.getByTestId("slot-root"));
    await user.type(screen.getByTestId("draft-given"), "Marie");
    await user.type(screen.getByTestId("draft-surname"), "Dupont");
    await user.selectOptions(screen.getByTestId("draft-status"), "LIVING");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() =>
      expect(screen.getByTestId("slot-root")).toHaveTextContent("Marie Dupont"),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/trees",
      expect.objectContaining({
        body: JSON.stringify({
          rootPerson: {
            name: { givenNames: ["Marie"], surnameParts: ["Dupont"] },
            gender: "UNKNOWN",
          },
        }),
      }),
    );
  });

  it("rejette l'enregistrement sans prénoms ni nom", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderWithLocale(<NewTreeWizard />);

    await user.click(screen.getByTestId("slot-root"));
    await user.type(screen.getByTestId("draft-given"), "Marie");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("ajoute un parent via l'API parents après la création de la souche", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          tree: { id: "tree-1", slug: "famille-dupont" },
          person: { id: "person-root" },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          parent: { id: "person-father" },
          relation: { type: "PARENT_CHILD" },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);
    renderWithLocale(<NewTreeWizard />);

    await user.click(screen.getByTestId("slot-root"));
    await user.type(screen.getByTestId("draft-given"), "Marie");
    await user.type(screen.getByTestId("draft-surname"), "Dupont");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await screen.findByText("Marie Dupont");

    await user.click(screen.getByTestId("slot-father"));
    await user.type(screen.getByTestId("draft-given"), "Jean");
    await user.type(screen.getByTestId("draft-surname"), "Martin");
    await user.selectOptions(screen.getByTestId("draft-gender"), "MALE");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() =>
      expect(screen.getByTestId("slot-father")).toHaveTextContent("Jean Martin"),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/trees/tree-1/parents",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          childId: "person-root",
          person: {
            name: { givenNames: ["Jean"], surnameParts: ["Martin"] },
            gender: "MALE",
          },
        }),
      }),
    );
  });
});