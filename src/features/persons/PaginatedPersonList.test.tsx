import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PaginatedPersonList } from "./PaginatedPersonList";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

describe("PaginatedPersonList", () => {
  it("charge la première page et affiche les personnes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          persons: [
            { id: "p1", slug: "jean-martin", name: { displayForm: "Jean Martin" } },
          ],
          nextCursor: "k2",
          hasMore: false,
        }),
      }),
    );

    render(<PaginatedPersonList treeId="t1" refreshKey={1} totalCount={1} />);

    await waitFor(() => {
      expect(screen.getByText("Jean Martin")).toBeInTheDocument();
    });
    expect(screen.getByText("1 personnes affichées")).toBeInTheDocument();
    expect(screen.getByText("1 personnes dans l'arbre")).toBeInTheDocument();
  });

  it("affiche le bouton charger plus et charge la page suivante", async () => {
    let call = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => {
        call += 1;
        return {
          ok: true,
          json: async () =>
            call === 1
              ? {
                  persons: [
                    { id: "p1", slug: "a", name: { displayForm: "Alice" } },
                  ],
                  nextCursor: "k2",
                  hasMore: true,
                }
              : {
                  persons: [
                    { id: "p2", slug: "b", name: { displayForm: "Bob" } },
                  ],
                  nextCursor: null,
                  hasMore: false,
                },
        };
      }),
    );

    const user = userEvent.setup();
    render(<PaginatedPersonList treeId="t1" refreshKey={1} totalCount={2} />);

    await waitFor(() => {
      expect(screen.getByText("Alice")).toBeInTheDocument();
    });
    await user.click(screen.getByTestId("load-more"));

    await waitFor(() => {
      expect(screen.getByText("Bob")).toBeInTheDocument();
    });
    expect(screen.getByText("2 personnes affichées")).toBeInTheDocument();
  });
});