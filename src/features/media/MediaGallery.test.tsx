import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MediaGallery } from "./MediaGallery";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

describe("MediaGallery", () => {
  beforeEach(() => {
    refresh.mockClear();
    vi.unstubAllGlobals();
  });

  it("affiche un message quand il n'y a aucun média", () => {
    render(<MediaGallery treeId="t1" personId="p1" items={[]} />);

    expect(screen.getByTestId("empty-media")).toHaveTextContent(
      "Aucun média pour cette personne.",
    );
  });

  it("liste les médias avec taille et badge sensible", () => {
    render(
      <MediaGallery
        treeId="t1"
        personId="p1"
        items={[
          {
            id: "m1",
            filename: "photo.jpg",
            type: "PHOTO",
            mimeType: "image/jpeg",
            size: 2048,
            sensitivity: "SENSITIVE",
          },
        ]}
      />,
    );

    expect(screen.getByText("photo.jpg")).toBeInTheDocument();
    expect(screen.getByText("2 Ko")).toBeInTheDocument();
    expect(screen.getByText("Sensible")).toBeInTheDocument();
  });

  it("téléverse un fichier via l'API", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<MediaGallery treeId="t1" personId="p1" items={[]} />);

    const file = new File(["bonjour"], "note.txt", { type: "text/plain" });
    await user.upload(screen.getByLabelText("Fichier"), file);
    await user.click(screen.getByRole("button", { name: "Téléverser" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/media",
      expect.objectContaining({ method: "POST" }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("supprime un média via l'API", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <MediaGallery
        treeId="t1"
        personId="p1"
        items={[
          {
            id: "m1",
            filename: "photo.jpg",
            type: "PHOTO",
            mimeType: "image/jpeg",
            size: 10,
            sensitivity: "NORMAL",
          },
        ]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Supprimer : photo.jpg" }));

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/media/m1", {
      method: "DELETE",
    });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });
});