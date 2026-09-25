import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountForm } from "./AccountForm";
import { messages } from "@/i18n/messages";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

describe("AccountForm", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("affiche les blocs nom, mot de passe et suppression", () => {
    render(<AccountForm />);

    expect(screen.getByText(messages.account.displayName)).toBeInTheDocument();
    expect(screen.getByText(messages.account.passwordSection)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: messages.account.deleteSection }),
    ).toBeInTheDocument();
  });

  it("pré-remplit le nom affiché fourni", () => {
    render(<AccountForm initialDisplayName="Marie Dupont" />);

    expect(
      screen.getByPlaceholderText(messages.account.displayNamePlaceholder),
    ).toHaveValue("Marie Dupont");
  });

  it("ouvre une confirmation explicite avant suppression", async () => {
    const user = userEvent.setup();
    render(<AccountForm />);

    await user.click(screen.getByRole("button", { name: messages.account.delete }));
    expect(
      screen.getByRole("heading", { name: messages.account.deleteConfirmTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(messages.account.deleteConfirmBody)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: messages.account.confirmDelete }),
    ).toBeInTheDocument();
  });

  it("n'appelle pas l'API si la confirmation est annulée", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<AccountForm />);

    await user.click(screen.getByRole("button", { name: messages.account.delete }));
    await user.click(screen.getByRole("button", { name: messages.account.cancel }));

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("supprime le compte après confirmation", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<AccountForm />);

    await user.click(screen.getByRole("button", { name: messages.account.delete }));
    await user.click(
      screen.getByRole("button", { name: messages.account.confirmDelete }),
    );

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/rgpd", { method: "DELETE" });
  });

  it("pré-remplit et enregistre le nom affiché", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<AccountForm initialDisplayName="Marie" />);

    const input = screen.getByPlaceholderText(
      messages.account.displayNamePlaceholder,
    );
    await user.clear(input);
    await user.type(input, "Marie Dupont");
    await user.click(screen.getByRole("button", { name: messages.account.save }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/me",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ displayName: "Marie Dupont" }),
      }),
    );
  });

  it("téléverse une photo de profil", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ avatarUrl: "/uploads/avatar-x.jpg" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<AccountForm />);

    const file = new File(["x"], "photo.png", { type: "image/png" });
    await user.upload(
      document.querySelector('input[type="file"]') as HTMLInputElement,
      file,
    );

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/me/avatar", expect.objectContaining({ method: "POST" }));
  });

  it("change la langue du compte", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<AccountForm />);

    await user.click(screen.getByLabelText(messages.account.languageEn));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/me",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ language: "en" }),
      }),
    );
  });

  it("affiche la confirmation du nom dans la carte du nom, pas dans celle de suppression", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));

    const user = userEvent.setup();
    render(<AccountForm initialDisplayName="Marie" />);
    await user.click(screen.getByRole("button", { name: messages.account.save }));

    const nameCard = screen.getByTestId("account-form");
    expect(await within(nameCard).findByText(messages.account.saved)).toBeInTheDocument();
    expect(within(screen.getByTestId("account-delete")).queryByText(messages.account.saved)).toBeNull();
  });

  it("affiche l'erreur du mot de passe dans la carte du mot de passe", async () => {
    const user = userEvent.setup();
    render(<AccountForm />);
    await user.click(screen.getByRole("button", { name: messages.account.updatePassword }));

    const passwordCard = screen.getByTestId("account-password");
    expect(within(passwordCard).getByRole("alert")).toHaveTextContent(messages.account.error);
    expect(within(screen.getByTestId("account-form")).queryByRole("alert")).toBeNull();
  });
});
describe("AccountForm — refonte ergonomique", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("propose une navigation d'ancrage vers les quatre sections", () => {
    render(<AccountForm />);
    const nav = screen.getByRole("navigation", { name: messages.account.navLabel });
    for (const label of [
      messages.account.navProfile,
      messages.account.navSecurity,
      messages.account.navPreferences,
      messages.account.navDanger,
    ]) {
      expect(within(nav).getByRole("link", { name: label })).toBeInTheDocument();
    }
  });

  it("fait défiler vers la section au clic sur la navigation", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const user = userEvent.setup();
    render(<AccountForm />);

    await user.click(screen.getByRole("link", { name: messages.account.navSecurity }));

    expect(scrollIntoView).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: messages.account.navSecurity })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("affiche/masque le mot de passe via le bouton œil", async () => {
    const user = userEvent.setup();
    render(<AccountForm />);
    const input = screen.getByPlaceholderText(messages.account.newPasswordPlaceholder);
    expect(input).toHaveAttribute("type", "password");

    const toggles = screen.getAllByRole("button", { name: messages.account.showPassword });
    expect(toggles).toHaveLength(4);
    await user.click(toggles[2]);

    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: messages.account.hidePassword })).toBeInTheDocument();
  });

  it("affiche les critères du mot de passe avant toute erreur", () => {
    render(<AccountForm />);
    expect(screen.getByText(messages.account.passwordHelp)).toBeInTheDocument();
  });

  it("l'avatar est un bouton qui ouvre le sélecteur de fichier", async () => {
    const user = userEvent.setup();
    render(<AccountForm />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const click = vi.spyOn(input, "click");

    await user.click(screen.getByRole("button", { name: messages.account.changePhoto }));

    expect(click).toHaveBeenCalled();
  });

  it("'Retirer la photo' est un vrai bouton, présent seulement avec une photo", () => {
    const { unmount } = render(<AccountForm />);
    expect(screen.queryByRole("button", { name: messages.account.removePhoto })).toBeNull();
    unmount();
    render(<AccountForm initialAvatarUrl="/uploads/a.jpg" />);
    expect(screen.getByRole("button", { name: messages.account.removePhoto })).toBeInTheDocument();
  });

  it("la zone sensible précise ce qui sera supprimé", () => {
    render(<AccountForm />);
    expect(within(screen.getByTestId("account-delete")).getByText(messages.account.deleteBody)).toBeInTheDocument();
  });
});

describe("AccountForm — changement d'e-mail", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
    const card = screen.getByTestId("account-email");
    const emailInput = within(card).getByLabelText(messages.account.emailLabel);
    await user.clear(emailInput);
    await user.type(emailInput, "nouveau@example.com");
    await user.type(within(card).getByLabelText(messages.account.emailPasswordLabel), "password-123");
    await user.click(within(card).getByRole("button", { name: messages.account.updateEmail }));
    return card;
  }

  it("pré-remplit l'e-mail actuel", () => {
    render(<AccountForm initialEmail="marie@example.com" />);
    expect(screen.getByLabelText(messages.account.emailLabel)).toHaveValue("marie@example.com");
  });

  it("envoie le nouvel e-mail avec le mot de passe actuel", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ email: "nouveau@example.com" }) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<AccountForm initialEmail="marie@example.com" />);

    const card = await fillAndSubmit(user);

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/me/email",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ email: "nouveau@example.com", currentPassword: "password-123" }),
      }),
    );
    expect(await within(card).findByText(messages.account.emailUpdated)).toBeInTheDocument();
  });

  it("n'appelle pas l'API sans mot de passe", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<AccountForm initialEmail="marie@example.com" />);

    await user.click(screen.getByRole("button", { name: messages.account.updateEmail }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(within(screen.getByTestId("account-email")).getByRole("alert")).toBeInTheDocument();
  });

  it("affiche l'erreur adaptée (mot de passe incorrect, e-mail déjà pris)", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }));
    const { unmount } = render(<AccountForm initialEmail="marie@example.com" />);
    let card = await fillAndSubmit(user);
    expect(await within(card).findByText(messages.account.wrongPassword)).toBeInTheDocument();
    unmount();

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({}) }));
    render(<AccountForm initialEmail="marie@example.com" />);
    card = await fillAndSubmit(user);
    expect(await within(card).findByText(messages.account.emailTaken)).toBeInTheDocument();
  });
});

describe("AccountForm — pas de préremplissage des mots de passe", () => {
  it("désactive l'autofill navigateur sur tous les champs mot de passe", () => {
    render(<AccountForm initialEmail="marie@example.com" />);
    const inputs = document.querySelectorAll<HTMLInputElement>(".password-field input");
    expect(inputs).toHaveLength(4);
    for (const input of inputs) {
      expect(input).toHaveAttribute("autocomplete", "new-password");
      expect(input).toHaveValue("");
    }
  });
});
