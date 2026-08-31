import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreateEventForm } from "./CreateEventForm";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

describe("CreateEventForm", () => {
  beforeEach(() => {
    refresh.mockClear();
    vi.unstubAllGlobals();
  });

  it("ajoute une naissance avec date partielle approximative", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <CreateEventForm
        treeId="t1"
        personId="p1"
        places={[{ id: "pl1", name: "Paris" }]}
      />,
    );

    await user.selectOptions(
      screen.getByLabelText("Type d'événement"),
      "BIRTH",
    );
    await user.type(screen.getByLabelText("Année"), "1800");
    await user.click(screen.getByLabelText("Approximative"));
    await user.selectOptions(screen.getByLabelText("Lieu"), "pl1");
    await user.click(screen.getByRole("button", { name: "Ajouter" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/events",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "t1",
          personId: "p1",
          type: "BIRTH",
          date: { start: { year: 1800, approximate: true } },
          placeId: "pl1",
        }),
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Événement ajouté.",
      ),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("désactive le bouton quand aucun champ n'est rempli", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <CreateEventForm treeId="t1" personId="p1" places={[]} />,
    );

    const button = screen.getByRole("button", { name: "Ajouter" });
    expect(button).toBeDisabled();

    await user.selectOptions(
      screen.getByLabelText("Type d'événement"),
      "RESIDENCE",
    );
    await user.click(button);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("affiche une erreur quand l'API échoue", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));

    const user = userEvent.setup();
    render(<CreateEventForm treeId="t1" personId="p1" places={[]} />);

    await user.type(screen.getByLabelText("Année"), "1800");
    await user.click(screen.getByRole("button", { name: "Ajouter" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Une erreur est survenue lors de l'ajout.",
      ),
    );
  });
});