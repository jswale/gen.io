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

  it("interroge l'API avec la recherche pour couvrir toutes les personnes de l'arbre", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => ({
      ok: true,
      json: async () =>
        url.includes("q=")
          ? {
              persons: [{ id: "p99", slug: "zoe-lambert", name: { displayForm: "Zoé Lambert" } }],
              nextCursor: null,
              hasMore: false,
            }
          : {
              persons: [{ id: "p1", slug: "a", name: { displayForm: "Alice" } }],
              nextCursor: "k2",
              hasMore: true,
            },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<PaginatedPersonList treeId="t1" refreshKey={1} totalCount={60} />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());

    // « Zoé Lambert » n'est pas dans la page chargée : elle doit venir du serveur.
    await user.type(screen.getByRole("searchbox"), "zoe");

    await waitFor(() => expect(screen.getByText("Zoé Lambert")).toBeInTheDocument());
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    const searchCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes("q="));
    expect(searchCalls.at(-1)?.[0]).toBe("/api/v1/trees/t1/persons?take=50&q=zoe");
  });

  it("affiche un message quand la recherche ne trouve personne", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => ({
        ok: true,
        json: async () =>
          url.includes("q=")
            ? { persons: [], nextCursor: null, hasMore: false }
            : {
                persons: [{ id: "p1", slug: "a", name: { displayForm: "Alice" } }],
                nextCursor: null,
                hasMore: false,
              },
      })),
    );

    const user = userEvent.setup();
    render(<PaginatedPersonList treeId="t1" refreshKey={1} totalCount={1} />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());

    await user.type(screen.getByRole("searchbox"), "xyz");

    await waitFor(() => expect(screen.getByTestId("no-search-results")).toBeInTheDocument());
    expect(screen.getByRole("searchbox")).toHaveValue("xyz");
  });
});