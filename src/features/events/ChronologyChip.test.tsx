import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChronologyChip } from "./ChronologyChip";
import { messages } from "@/i18n/messages";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

describe("ChronologyChip", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("n'affiche pas l'icône d'édition en lecture seule", () => {
    render(
      <ChronologyChip
        kind="photo"
        id="media-1"
        typeLabel={messages.events.contentTypePhoto}
        text="Acte de naissance"
        href="/api/v1/media/media-1"
        canEdit={false}
      />,
    );

    expect(screen.getByText(`${messages.events.contentTypePhoto} · Acte de naissance`)).toBeInTheDocument();
    expect(screen.queryByLabelText(messages.events.editContentLabel)).not.toBeInTheDocument();
  });

  it("modifie le titre d'un média via la puce", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(
      <ChronologyChip
        kind="document"
        id="media-2"
        typeLabel={messages.events.contentTypeDocument}
        text="Acte de naissance"
        href="/api/v1/media/media-2"
        canEdit
      />,
    );

    await user.click(screen.getByLabelText(messages.events.editContentLabel));
    const input = screen.getByRole("dialog").querySelector("input") as HTMLInputElement;
    await user.clear(input);
    await user.type(input, "Acte de naissance (scan)");
    await user.click(screen.getByRole("button", { name: messages.events.saveContentSubmit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/media/media-2",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ title: "Acte de naissance (scan)" }),
      }),
    );
  });

  it("modifie la référence d'une source via la puce", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(
      <ChronologyChip
        kind="source"
        id="assertion-1"
        typeLabel={messages.events.contentTypeSource}
        text="Recensement 1936"
        canEdit
      />,
    );

    await user.click(screen.getByLabelText(messages.events.editContentLabel));
    const input = screen.getByRole("dialog").querySelector("input") as HTMLInputElement;
    await user.clear(input);
    await user.type(input, "Recensement 1936, folio 2");
    await user.click(screen.getByRole("button", { name: messages.events.saveContentSubmit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/assertions/assertion-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ value: "Recensement 1936, folio 2" }),
      }),
    );
  });

  it("demande une confirmation avant de supprimer, puis supprime", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(
      <ChronologyChip
        kind="story"
        id="story-1"
        typeLabel={messages.events.contentTypeStory}
        text="Le mariage"
        storyTitle="Le mariage"
        storyBody="Un beau jour."
        canEdit
      />,
    );

    await user.click(screen.getByLabelText(messages.events.editContentLabel));
    await user.click(screen.getByRole("button", { name: messages.events.deleteContentSubmit }));

    expect(screen.getByText(messages.events.deleteContentConfirm)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: messages.events.deleteContentSubmit }));

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/stories/story-1", { method: "DELETE" });
  });

  it("ferme le popup au clic à l'extérieur", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <button>Ailleurs</button>
        <ChronologyChip
          kind="source"
          id="assertion-3"
          typeLabel={messages.events.contentTypeSource}
          text="Recensement 1936"
          canEdit
        />
      </div>,
    );

    await user.click(screen.getByLabelText(messages.events.editContentLabel));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Ailleurs" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("affiche une erreur si l'enregistrement échoue", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(
      <ChronologyChip
        kind="source"
        id="assertion-2"
        typeLabel={messages.events.contentTypeSource}
        text="Recensement 1936"
        canEdit
      />,
    );

    await user.click(screen.getByLabelText(messages.events.editContentLabel));
    await user.click(screen.getByRole("button", { name: messages.events.saveContentSubmit }));

    expect(await screen.findByText(messages.events.editContentError)).toBeInTheDocument();
  });

  it("affiche une puce Lieu sans icône d'édition", () => {
    render(
      <ChronologyChip
        kind="place"
        id="place-1"
        typeLabel={messages.events.contentTypePlace}
        text="Lagny"
        canEdit={false}
      />,
    );

    expect(screen.getByText(`${messages.events.contentTypePlace} · Lagny`)).toBeInTheDocument();
    expect(screen.queryByLabelText(messages.events.editContentLabel)).not.toBeInTheDocument();
  });
});
