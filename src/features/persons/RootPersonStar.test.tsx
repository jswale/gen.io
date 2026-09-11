import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RootPersonStar } from "./RootPersonStar";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

describe("RootPersonStar", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    refresh.mockClear();
  });

  it("affiche une étoile pleine et non cliquable quand c'est déjà la personne centrale", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(<RootPersonStar treeId="tree-1" personId="person-1" isRootPerson />);

    const star = screen.getByTestId("root-person-star");
    expect(star).toBeDisabled();
    expect(star).toHaveAttribute("aria-pressed", "true");
    expect(star).toHaveClass("root-person-star-active");

    await userEvent.click(star);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("appelle l'API et rafraîchit la page au clic quand ce n'est pas la personne centrale", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
    vi.stubGlobal("fetch", fetchMock);

    render(<RootPersonStar treeId="tree-1" personId="person-1" isRootPerson={false} />);

    const star = screen.getByTestId("root-person-star");
    expect(star).not.toBeDisabled();
    expect(star).toHaveAttribute("aria-pressed", "false");

    await user.click(star);

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/trees/tree-1/root-person",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ personId: "person-1" }),
      }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });
});
