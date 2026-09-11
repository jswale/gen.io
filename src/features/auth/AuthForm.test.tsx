import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthForm } from "./AuthForm";

describe("AuthForm", () => {
  let hrefValue = "";

  beforeEach(() => {
    vi.unstubAllGlobals();
    hrefValue = "";
    Object.defineProperty(window, "location", {
      value: {
        get href() {
          return hrefValue;
        },
        set href(value: string) {
          hrefValue = value;
        },
      },
      configurable: true,
    });
  });

  it("connecte via PATCH /api/v1/auth puis navigue vers /trees", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<AuthForm />);

    await user.type(screen.getByLabelText("Adresse e-mail"), "a@b.com");
    await user.type(screen.getByLabelText("Mot de passe"), "motdepasse123");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          email: "a@b.com",
          password: "motdepasse123",
          remember: true,
        }),
      }),
    );
    await waitFor(() => expect(hrefValue).toBe("/trees"));
  });

  it("envoie remember=false quand la case est décochée", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<AuthForm />);

    await user.type(screen.getByLabelText("Adresse e-mail"), "a@b.com");
    await user.type(screen.getByLabelText("Mot de passe"), "motdepasse123");
    await user.click(screen.getByLabelText("Se souvenir de moi"));
    await user.click(screen.getByRole("button", { name: "Se connecter" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth",
      expect.objectContaining({
        body: JSON.stringify({
          email: "a@b.com",
          password: "motdepasse123",
          remember: false,
        }),
      }),
    );
  });

  it("bascule en inscription et envoie POST avec nom affiché", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<AuthForm />);

    await user.click(screen.getByRole("button", { name: /Inscrivez-vous/ }));
    await user.type(screen.getByLabelText("Nom affiché"), "Jean");
    await user.type(screen.getByLabelText("Adresse e-mail"), "a@b.com");
    await user.type(screen.getByLabelText("Mot de passe"), "motdepasse123");
    await user.click(screen.getByRole("button", { name: "Créer le compte" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          email: "a@b.com",
          password: "motdepasse123",
          remember: true,
          displayName: "Jean",
        }),
      }),
    );
    await waitFor(() => expect(hrefValue).toBe("/trees"));
  });

  it("affiche une erreur quand l'API échoue", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ error: "Identifiants invalides." }),
      }),
    );

    const user = userEvent.setup();
    render(<AuthForm />);

    await user.type(screen.getByLabelText("Adresse e-mail"), "a@b.com");
    await user.type(screen.getByLabelText("Mot de passe"), "mauvais");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Identifiants invalides.",
      ),
    );
  });
});