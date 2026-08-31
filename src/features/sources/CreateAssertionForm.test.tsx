import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreateAssertionForm } from "./CreateAssertionForm";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const sources = [
  { id: "s1", title: "Registre paroissial" },
  { id: "s2", title: "Acte de baptême" },
];
const citations = [{ id: "c1", location: "folio 12" }];

describe("CreateAssertionForm", () => {
  beforeEach(() => {
    refresh.mockClear();
    vi.unstubAllGlobals();
  });

  it("crée une assertion avec confiance basse via l'API", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <CreateAssertionForm
        treeId="t1"
        personId="p1"
        sources={sources}
        citations={citations}
      />,
    );

    await user.selectOptions(
      screen.getByLabelText("Fait"),
      "BIRTH_DATE",
    );
    await user.type(screen.getByLabelText("Valeur"), "vers 1800");
    await user.selectOptions(screen.getByLabelText("Source"), "s1");
    await user.selectOptions(screen.getByLabelText("Citation (emplacement)"), "c1");
    await user.selectOptions(screen.getByLabelText("Confiance"), "LOW");
    await user.click(screen.getByRole("button", { name: "Ajouter l'assertion" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/assertions",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "t1",
          subjectId: "p1",
          predicate: "BIRTH_DATE",
          value: "vers 1800",
          sourceId: "s1",
          citationId: "c1",
          confidence: "LOW",
        }),
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Assertion ajoutée.",
      ),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("désactive le bouton sans valeur ou source", () => {
    render(
      <CreateAssertionForm
        treeId="t1"
        personId="p1"
        sources={sources}
        citations={citations}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Ajouter l'assertion" }),
    ).toBeDisabled();
  });

  it("affiche une erreur quand l'API échoue", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));

    const user = userEvent.setup();
    render(
      <CreateAssertionForm
        treeId="t1"
        personId="p1"
        sources={sources}
        citations={citations}
      />,
    );

    await user.type(screen.getByLabelText("Valeur"), "vers 1800");
    await user.selectOptions(screen.getByLabelText("Source"), "s1");
    await user.click(screen.getByRole("button", { name: "Ajouter l'assertion" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Une erreur est survenue lors de l'ajout.",
      ),
    );
  });
});