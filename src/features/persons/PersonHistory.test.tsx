import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PersonHistory, type HistoryItem } from "./PersonHistory";
import { createName } from "@/lib/domain/names/name";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const jean = createName({ givenNames: ["Jean"], surnameParts: ["Martin"] });
const jeanPierre = createName({
  givenNames: ["Jean", "Pierre"],
  surnameParts: ["Martin"],
});

describe("PersonHistory", () => {
  beforeEach(() => {
    refresh.mockClear();
    vi.unstubAllGlobals();
  });

  it("affiche un message quand l'historique est vide", () => {
    render(<PersonHistory personId="p1" items={[]} />);

    expect(screen.getByTestId("empty-history")).toHaveTextContent(
      "Aucune modification enregistrée.",
    );
    expect(screen.queryByTestId("history-list")).not.toBeInTheDocument();
  });

  it("affiche les actions avec l'ancienne et la nouvelle valeur", () => {
    const items: HistoryItem[] = [
      {
        id: "1",
        action: "UPDATE",
        actor: "system",
        createdAt: "2026-01-01T10:00:00Z",
        previousName: jean,
        newName: jeanPierre,
      },
    ];

    render(<PersonHistory personId="p1" items={items} />);

    expect(screen.getByText("Modification")).toBeInTheDocument();
    expect(
      screen.getByText("« Jean Martin » → « Jean Pierre Martin »"),
    ).toBeInTheDocument();
  });

  it("restaure via l'API et rafraîchit", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const items: HistoryItem[] = [
      {
        id: "1",
        action: "UPDATE",
        actor: "system",
        createdAt: "2026-01-01T10:00:00Z",
        previousName: jean,
        newName: jeanPierre,
      },
    ];

    const user = userEvent.setup();
    render(<PersonHistory personId="p1" items={items} />);

    await user.click(screen.getByRole("button", { name: "Restaurer cette version" }));

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/persons/p1/restore", {
      method: "POST",
    });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });
});