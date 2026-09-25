import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GedcomMergeDialog } from "./GedcomMergeDialog";
import { LocaleProvider } from "@/i18n/locale-context";
import { messages } from "@/i18n/messages";

const { router } = vi.hoisted(() => ({ router: { push: vi.fn(), refresh: vi.fn() } }));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

function renderDialog() {
  return render(
    <LocaleProvider locale="fr">
      <GedcomMergeDialog treeId="tree-1" treeSlug="famille-martin" treeName="Famille Martin" />
    </LocaleProvider>,
  );
}

describe("GedcomMergeDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("ouvre la popup d'import au clic, sans quitter la page", async () => {
    const user = userEvent.setup();
    renderDialog();
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: messages.gedcomMerge.navEntryAction }));

    const dialog = screen.getByRole("dialog", { name: messages.gedcomMerge.uploadTitle });
    expect(dialog).toHaveTextContent("Famille Martin");
    expect(within(dialog).getByLabelText(messages.gedcomMerge.uploadCardTitle)).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: messages.gedcomMerge.submitButton }),
    ).toBeDisabled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("se ferme avec le bouton de fermeture ou la touche Échap", async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole("button", { name: messages.gedcomMerge.navEntryAction }));
    await user.click(screen.getByRole("button", { name: messages.treeNew.cancel }));
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: messages.gedcomMerge.navEntryAction }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("envoie le fichier puis redirige vers l'écran de comparaison", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ sessionId: "s1" }) });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderDialog();
    await user.click(screen.getByRole("button", { name: messages.gedcomMerge.navEntryAction }));

    const dialog = screen.getByRole("dialog");
    const file = new File(["0 HEAD\n0 TRLR\n"], "famille.ged", { type: "text/plain" });
    await user.upload(within(dialog).getByLabelText(messages.gedcomMerge.uploadCardTitle), file);
    await user.click(within(dialog).getByRole("button", { name: messages.gedcomMerge.submitButton }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/trees/tree-1/gedcom-merge-sessions",
      expect.objectContaining({ method: "POST" }),
    );
    expect(router.push).toHaveBeenCalledWith("/trees/famille-martin/merge-import/s1");
  });
});
