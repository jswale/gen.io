import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DeleteTreeButton } from "./DeleteTreeButton";
import { LocaleProvider } from "@/i18n/locale-context";

const { router } = vi.hoisted(() => ({ router: { replace: vi.fn() } }));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

describe("DeleteTreeButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  function renderWithLocale(ui: React.ReactNode) {
    return render(<LocaleProvider locale="fr">{ui}</LocaleProvider>);
  }

  it("supprime l'arbre après confirmation et revient à la liste", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
    renderWithLocale(<DeleteTreeButton treeId="tree-1" treeName="Famille Martin" />);

    await user.click(screen.getByTestId("delete-tree"));
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Supprimer définitivement cet arbre ?",
    );
    expect(screen.getByRole("dialog")).toHaveTextContent("Famille Martin");

    await user.click(screen.getByTestId("confirm-delete-tree"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/trees/tree-1", {
      method: "DELETE",
    });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/trees"));
  });

  it("annule la suppression sans appeler l'API", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderWithLocale(<DeleteTreeButton treeId="tree-1" treeName="Famille Martin" />);

    await user.click(screen.getByTestId("delete-tree"));
    await user.click(screen.getByRole("button", { name: "Annuler" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});