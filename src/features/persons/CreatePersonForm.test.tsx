import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreatePersonForm } from "./CreatePersonForm";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

describe("CreatePersonForm", () => {
  beforeEach(() => {
    refresh.mockClear();
    vi.unstubAllGlobals();
  });

  it("ajoute une personne via l'API avec un nom composé", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<CreatePersonForm treeId="tree-1" />);

    await user.type(screen.getByLabelText("Prénoms"), "Marie Jeanne");
    await user.type(screen.getByLabelText("Nom de famille"), "La Fontaine");
    await user.type(screen.getByLabelText("Particule (optionnel)"), "de");
    await user.click(screen.getByRole("button", { name: "Ajouter" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/persons",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          name: {
            givenNames: ["Marie", "Jeanne"],
            surnameParts: ["La Fontaine"],
            prefix: "de",
          },
        }),
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Personne ajoutée."),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("n'envoie pas si prénoms et nom sont vides", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<CreatePersonForm treeId="tree-1" />);

    await user.click(screen.getByRole("button", { name: "Ajouter" }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("affiche une erreur quand l'API échoue", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));

    const user = userEvent.setup();
    render(<CreatePersonForm treeId="tree-1" />);

    await user.type(screen.getByLabelText("Prénoms"), "Marie");
    await user.click(screen.getByRole("button", { name: "Ajouter" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Une erreur est survenue lors de l'ajout.",
      ),
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});