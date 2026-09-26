import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocaleProvider } from "@/i18n/locale-context";
import { MergePersonModal } from "./MergePersonModal";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const summary = (id: string, name: string, over: object = {}) => ({
  id,
  slug: id,
  displayForm: name,
  gender: "UNKNOWN",
  hasPortrait: false,
  relatives: { parents: [], spouses: [], children: [] },
  eventCount: 0,
  mediaCount: 0,
  ...over,
});

const preview = {
  keep: summary("p1", "Marie Martin", { birth: { date: { start: { year: 1900 } } } }),
  other: summary("p2", "Marie Jeanne Martin", {
    gender: "FEMALE",
    birth: { date: { start: { year: 1901 } }, place: "Paris" },
    relatives: { parents: [], spouses: ["Jean Durand"], children: ["Paul Martin"] },
  }),
};

function stubFetch() {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit): Promise<{ ok: boolean; json: () => Promise<unknown> }> => {
    if (url.startsWith("/api/v1/search")) {
      return {
        ok: true,
        json: async () => ({
          results: [
            { id: "p1", name: "Marie Martin", slug: "p1" },
            { id: "p2", name: "Marie Jeanne Martin", slug: "p2", birthYear: 1901, deathYear: 1980 },
          ],
        }),
      };
    }
    if (init?.method === "POST") return { ok: true, json: async () => ({ ok: true }) };
    return { ok: true, json: async () => preview };
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderModal() {
  return render(
    <LocaleProvider locale="fr">
      <MergePersonModal personId="p1" treeId="t1" />
    </LocaleProvider>,
  );
}

describe("MergePersonModal", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    refresh.mockClear();
  });

  it("recherche un doublon en excluant la fiche courante, puis affiche la comparaison", async () => {
    const user = userEvent.setup();
    stubFetch();
    renderModal();

    await user.click(screen.getByTestId("merge-person-open"));
    await user.type(screen.getByTestId("merge-search-input"), "Marie");
    const results = await screen.findAllByTestId("merge-result");
    expect(results).toHaveLength(1);
    expect(results[0]).toHaveTextContent("Marie Jeanne Martin");
    expect(results[0]).toHaveTextContent("1901 – 1980");

    await user.click(results[0]);
    expect(await screen.findByTestId("merge-row-name")).toBeInTheDocument();
    expect(screen.getByTestId("merge-name-keep")).toBeChecked();
    // Genre : la fiche courante n'en a pas, celle à fusionner oui → proposée par défaut.
    expect(screen.getByTestId("merge-gender-other")).toBeChecked();
    expect(screen.getByText(/Paul Martin/)).toBeInTheDocument();
    expect(screen.getByText(/Jean Durand/)).toBeInTheDocument();
  });

  it("envoie les choix de l'utilisateur et rafraîchit la fiche", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch();
    renderModal();

    await user.click(screen.getByTestId("merge-person-open"));
    await user.type(screen.getByTestId("merge-search-input"), "Marie");
    await user.click(await screen.findByTestId("merge-result"));
    await screen.findByTestId("merge-row-name");
    await user.click(screen.getByTestId("merge-name-other"));
    await user.click(screen.getByTestId("merge-submit"));

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(post?.[0]).toBe("/api/v1/persons/p1/merge");
    expect(JSON.parse(post?.[1]?.body as string)).toEqual({
      otherId: "p2",
      choices: { name: "other", gender: "other", birth: "keep", death: "keep", portrait: "keep" },
    });
  });

  it("affiche une erreur si la fusion échoue", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch();
    renderModal();
    await user.click(screen.getByTestId("merge-person-open"));
    await user.type(screen.getByTestId("merge-search-input"), "Marie");
    await user.click(await screen.findByTestId("merge-result"));
    await screen.findByTestId("merge-row-name");
    fetchMock.mockImplementationOnce(async () => ({ ok: false, json: async () => ({}) }));
    await user.click(screen.getByTestId("merge-submit"));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });
});
