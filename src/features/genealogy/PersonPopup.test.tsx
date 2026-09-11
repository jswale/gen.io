import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AddMenuButton, PersonPopup } from "./PersonPopup";
import { messages } from "@/i18n/messages";
import { LocaleProvider } from "@/i18n/locale-context";
import type { GenealogyPerson } from "@/lib/domain/genealogy/tree";

const person: GenealogyPerson = {
  id: "person-1",
  slug: "jean-martin",
  displayForm: "Jean Martin",
  gender: "MALE",
  givenNames: ["Jean"],
  surnameParts: ["Martin"],
};

function noop() {}

describe("AddMenuButton", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("affiche le libellé personnalisé et pas le menu tant qu'on n'a pas cliqué", () => {
    render(
      <AddMenuButton
        canAddSibling={false}
        label={messages.persons.addRelationAction}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: messages.persons.addRelationAction })).toBeInTheDocument();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("affiche le menu déroulant au clic, avec les choix conjoint/enfant/père/mère", async () => {
    const user = userEvent.setup();
    render(
      <AddMenuButton
        canAddSibling={false}
        label={messages.persons.addRelationAction}
        onSelect={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: messages.persons.addRelationAction }));

    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getByText(messages.trees.genealogyAddSpouse)).toBeInTheDocument();
    expect(screen.getByText(messages.trees.genealogyAddChild)).toBeInTheDocument();
    expect(screen.getByText(messages.trees.genealogyAddFather)).toBeInTheDocument();
    expect(screen.getByText(messages.trees.genealogyAddMother)).toBeInTheDocument();
    expect(screen.queryByText(messages.trees.genealogyAddSibling)).not.toBeInTheDocument();
  });

  it("propose la fratrie quand canAddSibling est vrai", async () => {
    const user = userEvent.setup();
    render(<AddMenuButton canAddSibling onSelect={vi.fn()} />);

    await user.click(screen.getByTestId("person-popup-add-menu-btn"));

    expect(screen.getByText(messages.trees.genealogyAddSibling)).toBeInTheDocument();
  });

  it("appelle onSelect avec le mode choisi et referme le menu", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<AddMenuButton canAddSibling={false} onSelect={onSelect} />);

    await user.click(screen.getByTestId("person-popup-add-menu-btn"));
    await user.click(screen.getByText(messages.trees.genealogyAddSpouse));

    expect(onSelect).toHaveBeenCalledWith("spouse");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("ferme le menu au clic en dehors", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <AddMenuButton canAddSibling={false} onSelect={vi.fn()} />
        <button type="button">Ailleurs</button>
      </div>,
    );

    await user.click(screen.getByTestId("person-popup-add-menu-btn"));
    expect(screen.getByRole("menu")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Ailleurs" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

describe("PersonPopup", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("n'affiche pas l'étoile « personne centrale » en mode création (ajout direct)", () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));

    render(
      <LocaleProvider locale="fr">
        <PersonPopup
          treeId="tree-1"
          person={person}
          canAddSibling={false}
          initialMode="father"
          isCenter={false}
          onClose={noop}
          onAdded={noop}
          onEdited={noop}
          onCenterChanged={noop}
        />
      </LocaleProvider>,
    );

    expect(screen.queryByTestId("person-popup-set-center")).not.toBeInTheDocument();
  });

  it("affiche l'étoile en vue détail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ person: { living: true } }) }),
    );

    render(
      <LocaleProvider locale="fr">
        <PersonPopup
          treeId="tree-1"
          person={person}
          canAddSibling={false}
          isCenter={false}
          onClose={noop}
          onAdded={noop}
          onEdited={noop}
          onCenterChanged={noop}
        />
      </LocaleProvider>,
    );

    expect(await screen.findByTestId("person-popup-set-center")).toBeInTheDocument();
  });
});
