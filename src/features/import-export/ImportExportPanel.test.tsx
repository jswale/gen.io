import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ImportExportPanel } from "./ImportExportPanel";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

describe("ImportExportPanel", () => {
  beforeEach(() => {
    refresh.mockClear();
    vi.unstubAllGlobals();
  });

  it("prévisualise l'import et affiche les doublons proposés", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          format: "GEDCOM",
          preview: [
            { givenNames: ["Jean"], surnameParts: ["Martin"], displayForm: "Jean Martin" },
            {
              givenNames: ["Jean"],
              surnameParts: ["Martin"],
              displayForm: "Jean Martin",
              duplicate: { slug: "jean-martin", displayForm: "Jean Martin" },
            },
          ],
        }),
      }),
    );

    const user = userEvent.setup();
    render(<ImportExportPanel treeId="t1" recentImportId={null} />);

    await user.type(
      screen.getByLabelText("Contenu GEDCOM ou JSON"),
      "0 HEAD\n0 @I1@ INDI\n1 NAME Jean /Martin/",
    );
    await user.click(screen.getByRole("button", { name: "Prévisualiser" }));

    await waitFor(() => {
      expect(screen.getByTestId("import-preview")).toBeInTheDocument();
    });
    expect(screen.getAllByText("Jean Martin").length).toBeGreaterThan(0);
    expect(screen.getByText("Doublon proposé")).toBeInTheDocument();
  });

  it("affiche le bouton d'annulation quand un import récent existe", async () => {
    render(
      <ImportExportPanel treeId="t1" recentImportId="imp1" />,
    );

    expect(
      screen.getByRole("button", { name: "Annuler cet import" }),
    ).toBeInTheDocument();
  });
});