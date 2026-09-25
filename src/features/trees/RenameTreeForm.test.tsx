import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RenameTreeForm } from "./RenameTreeForm";
import { messages } from "@/i18n/messages";

const refresh = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh, replace }),
}));

function renderForm() {
  return render(
    <RenameTreeForm treeId="t1" initialName="Famille Martin" initialSlug="famille-martin" />,
  );
}

const nameInput = () => screen.getByRole("textbox", { name: messages.trees.renameLabel });
const slugInput = () => screen.getByRole("textbox", { name: messages.trees.slugLabel });
const submit = () => screen.getByRole("button", { name: messages.trees.renameSubmit });

describe("RenameTreeForm", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    refresh.mockClear();
    replace.mockClear();
  });

  it("pré-remplit le nom et l'adresse, bouton désactivé tant que rien n'a changé", () => {
    renderForm();
    expect(nameInput()).toHaveValue("Famille Martin");
    expect(slugInput()).toHaveValue("famille-martin");
    expect(submit()).toBeDisabled();
  });

  it("renomme l'arbre sans toucher à l'adresse et rafraîchit la page", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderForm();
    await user.clear(nameInput());
    await user.type(nameInput(), " Famille Dupré ");
    await user.click(submit());

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/trees/t1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Famille Dupré" }),
    });
    expect(await screen.findByRole("status")).toHaveTextContent(messages.trees.renameSuccess);
    expect(refresh).toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("change l'adresse (mise en forme) et bascule sur la nouvelle URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderForm();
    await user.clear(slugInput());
    await user.type(slugInput(), "Les Dupré");
    expect(screen.getByText(/\/trees\/les-dupre/)).toBeInTheDocument();
    await user.click(submit());

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/trees/t1",
      expect.objectContaining({ body: JSON.stringify({ slug: "les-dupre" }) }),
    );
    expect(replace).toHaveBeenCalledWith("/trees/les-dupre/admin");
  });

  it("signale une adresse déjà utilisée par un autre arbre", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({}) }));

    const user = userEvent.setup();
    renderForm();
    await user.clear(slugInput());
    await user.type(slugInput(), "autre-arbre");
    await user.click(submit());

    expect(await screen.findByRole("alert")).toHaveTextContent(messages.trees.slugTaken);
    expect(replace).not.toHaveBeenCalled();
  });

  it("n'autorise ni un nom vide ni une adresse vide", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.clear(nameInput());
    expect(submit()).toBeDisabled();

    await user.type(nameInput(), "Famille Dupré");
    await user.clear(slugInput());
    await user.type(slugInput(), "---");
    expect(submit()).toBeDisabled();
  });
});
