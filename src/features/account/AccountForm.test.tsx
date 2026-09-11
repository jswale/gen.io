import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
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
});