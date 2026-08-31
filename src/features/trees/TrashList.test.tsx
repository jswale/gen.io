import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TrashList } from "./TrashList";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

describe("TrashList", () => {
  beforeEach(() => {
    refresh.mockClear();
    vi.unstubAllGlobals();
  });

  it("affiche un message quand la corbeille est vide", () => {
    render(<TrashList items={[]} />);

    expect(screen.getByTestId("empty-trash")).toHaveTextContent(
      "La corbeille est vide.",
    );
    expect(screen.queryByTestId("trash-list")).not.toBeInTheDocument();
  });

  it("restaure un arbre via l'API", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <TrashList items={[{ id: "t1", name: "Famille Martin", deletedAt: null }]} />,
    );

    await user.click(screen.getByRole("button", { name: "Restaurer" }));

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/trees/t1", {
      method: "PATCH",
    });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });
});