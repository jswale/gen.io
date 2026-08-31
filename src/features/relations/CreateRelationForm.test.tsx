import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreateRelationForm } from "./CreateRelationForm";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const persons = [
  { id: "a", displayForm: "Alice Martin" },
  { id: "b", displayForm: "Bob Martin" },
  { id: "c", displayForm: "Carol Martin" },
];

describe("CreateRelationForm", () => {
  beforeEach(() => {
    refresh.mockClear();
    vi.unstubAllGlobals();
  });

  it("crée une union via l'API", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<CreateRelationForm treeId="tree-1" persons={persons} />);

    await user.selectOptions(screen.getByLabelText("Type de relation"), "UNION");
    await user.selectOptions(
      screen.getByLabelText("Personne 1"),
      persons[0].id,
    );
    await user.selectOptions(
      screen.getByLabelText("Personne 2"),
      persons[1].id,
    );
    await user.click(screen.getByRole("button", { name: "Créer la relation" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/relations",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          type: "UNION",
          certainty: "HIGH",
          participations: [
            { personId: "a", role: "SPOUSE", sequence: 1 },
            { personId: "b", role: "SPOUSE", sequence: 2 },
          ],
        }),
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Relation créée."),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("envoie un lien parent-enfant quand le type change", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<CreateRelationForm treeId="tree-1" persons={persons} />);

    await user.selectOptions(
      screen.getByLabelText("Type de relation"),
      "PARENT_CHILD",
    );
    await user.selectOptions(
      screen.getByLabelText("Nom affiché"),
      persons[0].id,
    );
    await user.selectOptions(screen.getByLabelText("Non renseigné"), persons[2].id);
    await user.click(screen.getByRole("button", { name: "Créer la relation" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/relations",
      expect.objectContaining({
        body: JSON.stringify({
          treeId: "tree-1",
          type: "PARENT_CHILD",
          certainty: "HIGH",
          participations: [
            { personId: "a", role: "PARENT" },
            { personId: "c", role: "CHILD" },
          ],
        }),
      }),
    );
  });

  it("n'affiche pas le formulaire si moins de deux personnes", () => {
    render(<CreateRelationForm treeId="tree-1" persons={[persons[0]]} />);

    expect(screen.queryByRole("button", { name: "Créer la relation" })).not.toBeInTheDocument();
    expect(screen.getByText(/Ajoutez au moins deux personnes/)).toBeInTheDocument();
  });

  it("affiche une erreur quand l'API échoue", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));

    const user = userEvent.setup();
    render(<CreateRelationForm treeId="tree-1" persons={persons} />);

    await user.selectOptions(screen.getByLabelText("Personne 1"), "a");
    await user.selectOptions(screen.getByLabelText("Personne 2"), "b");
    await user.click(screen.getByRole("button", { name: "Créer la relation" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Une erreur est survenue lors de la création.",
      ),
    );
  });
});