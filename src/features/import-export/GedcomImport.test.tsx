import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GedcomImport } from "./GedcomImport";
import { LocaleProvider } from "@/i18n/locale-context";

const push = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));

function renderWithLocale(ui: React.ReactNode) {
  render(<LocaleProvider locale="fr">{ui}</LocaleProvider>);
}

const SAMPLE_GEDCOM = `0 HEAD
0 @I1@ INDI
1 NAME Jean /Martin/
0 @I2@ INDI
1 NAME Marie /Durand/
`;

function gedcomFile() {
  return new File([SAMPLE_GEDCOM], "famille.ged", { type: "text/plain" });
}

describe("GedcomImport", () => {
  beforeEach(() => {
    push.mockClear();
    refresh.mockClear();
    vi.unstubAllGlobals();
  });

  it("affiche le panneau d'import en popup et appelle onClose au clic sur Fermer", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithLocale(<GedcomImport onClose={onClose} />);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Fermer" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("appelle onClose au clic sur le fond de la popup", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithLocale(<GedcomImport onClose={onClose} />);

    await user.click(screen.getByRole("presentation"));
    expect(onClose).toHaveBeenCalled();
  });

  it("accepte un fichier déposé par glisser-déposer sur la zone de dépôt", async () => {
    renderWithLocale(<GedcomImport onClose={vi.fn()} />);

    const input = screen.getByLabelText("Fichier GEDCOM (.ged)");
    const dropzone = input.closest(".gedcom-dropzone") as HTMLElement;

    fireEvent.drop(dropzone, { dataTransfer: { files: [gedcomFile()] } });

    await waitFor(() => {
      expect(screen.getByText(/Fichier : famille.ged/)).toBeInTheDocument();
    });
  });

  it("importe directement (sans étape d'aperçu) : crée un nouvel arbre puis appelle l'API import", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ tree: { id: "new-tree", slug: "famille-importee-abc123" } }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderWithLocale(<GedcomImport onClose={vi.fn()} />);

    await user.upload(screen.getByLabelText("Fichier GEDCOM (.ged)"), gedcomFile());
    await waitFor(() => {
      expect(screen.getByText(/Fichier : famille.ged/)).toBeInTheDocument();
    });
    // Le bouton d'import est disponible directement, sans étape d'aperçu.
    expect(screen.queryByTestId("gedcom-preview")).not.toBeInTheDocument();

    await user.type(
      screen.getByLabelText("Nom du nouvel arbre"),
      "Famille importée",
    );
    await user.click(screen.getByRole("button", { name: "Confirmer l'import" }));

    // 1er fetch : création de l'arbre, 2e : confirmation de l'import
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: "POST",
      body: expect.stringContaining('"name":"Famille importée"'),
    });
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: "POST",
      body: expect.stringContaining('"confirm":true'),
    });
    // Le redirect utilise le slug (adressage des pages d'arbre), pas l'id.
    await waitFor(() => expect(push).toHaveBeenCalledWith("/trees/famille-importee-abc123"));
  });

  it("désactive le bouton et affiche un indicateur de chargement pendant l'import, pour empêcher un double import", async () => {
    let resolveCreate!: (value: unknown) => void;
    const createPending = new Promise((resolve) => {
      resolveCreate = resolve;
    });
    const fetchMock = vi.fn().mockReturnValueOnce(createPending);
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderWithLocale(<GedcomImport onClose={vi.fn()} />);

    await user.upload(screen.getByLabelText("Fichier GEDCOM (.ged)"), gedcomFile());
    await waitFor(() => {
      expect(screen.getByText(/Fichier : famille.ged/)).toBeInTheDocument();
    });

    const importButton = screen.getByRole("button", { name: "Confirmer l'import" });
    await user.click(importButton);

    // Dès le clic : bouton désactivé, texte de chargement, un seul appel réseau
    // même si l'utilisateur re-clique pendant que l'import est en cours.
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Import en cours…" })).toBeDisabled();
    });
    await user.click(screen.getByRole("button", { name: "Import en cours…" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveCreate({ ok: true, json: async () => ({ tree: { id: "t", slug: "t-slug" } }) });
  });
});
