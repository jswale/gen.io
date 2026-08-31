import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreateTreeForm } from "./CreateTreeForm";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

describe("CreateTreeForm", () => {
  beforeEach(() => {
    refresh.mockClear();
    vi.unstubAllGlobals();
  });

  it("crée un arbre via l'API et affiche une confirmation", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<CreateTreeForm />);

    await user.type(screen.getByLabelText("Nom de l'arbre"), "Famille Martin");
    await user.click(screen.getByRole("button", { name: "Créer" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/trees",
      expect.objectContaining({ method: "POST" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Arbre créé."),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("affiche une erreur quand l'API échoue", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));

    const user = userEvent.setup();
    render(<CreateTreeForm />);

    await user.type(screen.getByLabelText("Nom de l'arbre"), "Famille");
    await user.click(screen.getByRole("button", { name: "Créer" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Une erreur est survenue lors de la création.",
      ),
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it("ne soumet pas un nom vide", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<CreateTreeForm />);

    await user.click(screen.getByRole("button", { name: "Créer" }));

    expect(fetchMock).not.toHaveBeenCalled();
  });
});