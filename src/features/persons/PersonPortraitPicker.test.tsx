import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PersonPortraitPicker } from "./PersonPortraitPicker";
import { messages } from "@/i18n/messages";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

describe("PersonPortraitPicker", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    refresh.mockClear();
  });

  it("affiche le placeholder sans bouton d'édition en lecture seule", () => {
    render(
      <PersonPortraitPicker
        treeId="tree-1"
        personId="person-1"
        displayName="Jean Martin"
        photos={[]}
        canEdit={false}
      />,
    );

    expect(screen.getByText(messages.persons.photoPlaceholder)).toBeInTheDocument();
    expect(
      screen.queryByLabelText(messages.persons.changePhotoAction),
    ).not.toBeInTheDocument();
  });

  it("affiche la photo de profil choisie", () => {
    render(
      <PersonPortraitPicker
        treeId="tree-1"
        personId="person-1"
        displayName="Jean Martin"
        portraitId="media-1"
        photos={[]}
        canEdit={false}
      />,
    );

    expect(screen.getByAltText("Jean Martin")).toHaveAttribute("src", "/api/v1/media/media-1");
  });

  it("téléverse une nouvelle photo et la définit comme photo de profil", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ media: { id: "media-new" } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(
      <PersonPortraitPicker
        treeId="tree-1"
        personId="person-1"
        displayName="Jean Martin"
        photos={[]}
        canEdit
      />,
    );

    await user.click(screen.getByLabelText(messages.persons.changePhotoAction));
    const fileInput = screen
      .getByTestId("person-portrait-picker")
      .querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["x"], "photo.png", { type: "image/png" });
    await user.upload(fileInput, file);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/v1/media",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/v1/persons/person-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ portraitMediaId: "media-new" }),
      }),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("réutilise une photo déjà ajoutée comme photo de profil", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(
      <PersonPortraitPicker
        treeId="tree-1"
        personId="person-1"
        displayName="Jean Martin"
        photos={[{ id: "media-2", title: "Acte de naissance" }]}
        canEdit
      />,
    );

    await user.click(screen.getByLabelText(messages.persons.changePhotoAction));
    await user.click(screen.getByRole("button", { name: "Acte de naissance" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/persons/person-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ portraitMediaId: "media-2" }),
      }),
    );
  });

  it("retire la photo de profil", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(
      <PersonPortraitPicker
        treeId="tree-1"
        personId="person-1"
        displayName="Jean Martin"
        portraitId="media-1"
        photos={[]}
        canEdit
      />,
    );

    await user.click(screen.getByLabelText(messages.persons.changePhotoAction));
    await user.click(screen.getByRole("button", { name: messages.persons.removePhotoAction }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/persons/person-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ portraitMediaId: null }),
      }),
    );
  });
});
