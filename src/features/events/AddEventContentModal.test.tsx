import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AddEventContentModal } from "./AddEventContentModal";
import { messages } from "@/i18n/messages";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const events = [
  { id: "event-1", label: "1928 · Naissance", subjectId: "person-1" },
  { id: "event-2", label: "2004 · Décès", subjectId: "person-2" },
];

function renderModal(onClose = vi.fn()) {
  return render(
    <AddEventContentModal
      treeId="tree-1"
      personId="person-1"
      personName="Jean Martin"
      events={events}
      initialEventId="event-1"
      onClose={onClose}
    />,
  );
}

describe("AddEventContentModal", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("affiche le titre, le sous-titre et l'événement pré-sélectionné", () => {
    renderModal();

    expect(screen.getByText(messages.events.addContentModalTitle)).toBeInTheDocument();
    expect(
      screen.getByText(messages.events.addContentModalSubtitle.replace("{name}", "Jean Martin")),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(messages.events.linkedEventLabel)).toHaveValue("event-1");
  });

  it("téléverse une photo pour l'événement sélectionné", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const onClose = vi.fn();

    const user = userEvent.setup();
    renderModal(onClose);

    const dropzone = screen.getByText(messages.events.dropzoneLabel);
    const fileInput = dropzone.parentElement?.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["x"], "photo.png", { type: "image/png" });
    await user.upload(fileInput, file);
    await user.click(screen.getByRole("button", { name: messages.events.addContentSubmit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/media",
      expect.objectContaining({ method: "POST" }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("crée une histoire pour un autre événement choisi dans la liste", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: messages.events.contentTypeStory }));
    await user.selectOptions(screen.getByLabelText(messages.events.linkedEventLabel), "event-2");
    await user.type(
      screen.getByPlaceholderText(messages.events.storyBodyPlaceholder),
      "Un beau jour d'été.",
    );
    await user.click(screen.getByRole("button", { name: messages.events.addContentSubmit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/stories",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          eventId: "event-2",
          body: "Un beau jour d'été.",
        }),
      }),
    );
  });

  it("crée une source à partir d'une simple référence en texte libre", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: messages.events.contentTypeSource }));
    expect(screen.queryByLabelText(messages.sources.sourceSelectLabel)).not.toBeInTheDocument();

    await user.type(
      screen.getByPlaceholderText(messages.events.sourceReferencePlaceholder),
      "Acte de naissance, Mairie de Paris (11e), 1928",
    );
    await user.click(screen.getByRole("button", { name: messages.events.addContentSubmit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/assertions",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          subjectId: "person-1",
          eventId: "event-1",
          predicate: "OTHER",
          value: "Acte de naissance, Mairie de Paris (11e), 1928",
          sourceTitle: "Acte de naissance, Mairie de Paris (11e), 1928",
          confidence: "MEDIUM",
        }),
      }),
    );
  });

  it("rattache le contenu au sujet de l'événement choisi, pas à un sujet fixe", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: messages.events.contentTypeSource }));
    await user.selectOptions(screen.getByLabelText(messages.events.linkedEventLabel), "event-2");
    await user.type(
      screen.getByPlaceholderText(messages.events.sourceReferencePlaceholder),
      "Acte de décès",
    );
    await user.click(screen.getByRole("button", { name: messages.events.addContentSubmit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/assertions",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          subjectId: "person-2",
          eventId: "event-2",
          predicate: "OTHER",
          value: "Acte de décès",
          sourceTitle: "Acte de décès",
          confidence: "MEDIUM",
        }),
      }),
    );
  });

  it("ferme la fenêtre au clic sur Annuler", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderModal(onClose);

    await user.click(screen.getByRole("button", { name: messages.events.cancel }));

    expect(onClose).toHaveBeenCalled();
  });

  it("désactive le bouton d'ajout tant que le fichier n'est pas choisi", () => {
    renderModal();

    expect(screen.getByRole("button", { name: messages.events.addContentSubmit })).toBeDisabled();
  });
});
