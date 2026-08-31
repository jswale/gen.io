import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SearchBox } from "./SearchBox";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

describe("SearchBox", () => {
  it("affiche le message d'invite au départ", () => {
    render(<SearchBox />);
    expect(screen.getByText(/Saisissez une recherche/)).toBeInTheDocument();
  });

  it("affiche les résultats de recherche", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          results: [
            { type: "person", id: "1", slug: "elodie-dupont", name: "Élodie Dupont", score: 1 },
            { type: "source", id: "2", title: "Registre paroissial", score: 0.5 },
          ],
        }),
      }),
    );

    const user = userEvent.setup();
    render(<SearchBox />);

    await user.type(screen.getByLabelText("Recherche"), "dupont");
    await user.click(screen.getByRole("button", { name: "Rechercher" }));

    await waitFor(() => {
      expect(screen.getByTestId("search-results")).toBeInTheDocument();
    });
    expect(screen.getByText("Élodie Dupont")).toBeInTheDocument();
    expect(screen.getByText("Registre paroissial")).toBeInTheDocument();
  });

  it("affiche aucun résultat", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ results: [] }),
      }),
    );

    const user = userEvent.setup();
    render(<SearchBox />);

    await user.type(screen.getByLabelText("Recherche"), "inconnu");
    await user.click(screen.getByRole("button", { name: "Rechercher" }));

    await waitFor(() => {
      expect(screen.getByTestId("search-no-results")).toBeInTheDocument();
    });
  });
});