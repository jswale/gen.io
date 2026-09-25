import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AddMemberForm } from "./AddMemberForm";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

describe("AddMemberForm", () => {
  beforeEach(() => {
    refresh.mockClear();
    vi.unstubAllGlobals();
  });

  it("invite un membre avec un rôle via l'API", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<AddMemberForm treeId="t1" />);

    await user.type(
      screen.getByLabelText("Adresse e-mail du membre"),
      "membre@example.com",
    );
    await user.selectOptions(screen.getByLabelText("Rôle"), "READER");
    await user.click(screen.getByRole("button", { name: "Inviter" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/trees/t1/members",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "membre@example.com", role: "READER" }),
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Membre ajouté."),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("affiche une erreur quand l'API échoue", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));

    const user = userEvent.setup();
    render(<AddMemberForm treeId="t1" />);

    await user.type(
      screen.getByLabelText("Adresse e-mail du membre"),
      "membre@example.com",
    );
    await user.click(screen.getByRole("button", { name: "Inviter" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Une erreur est survenue.",
      ),
    );
  });

  it("regroupe la liste des membres et l'invitation sous le titre Membres", () => {
    render(
      <AddMemberForm
        treeId="t1"
        members={[
          { userId: "u1", name: "Jonathan", role: "OWNER" },
          { userId: "u2", name: "marie@example.com", role: "READER" },
        ]}
      />,
    );

    expect(screen.getByRole("heading", { name: "Membres" })).toBeInTheDocument();
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Jonathan");
    expect(rows[0]).toHaveTextContent("Propriétaire");
    expect(rows[1]).toHaveTextContent("marie@example.com");
    expect(rows[1]).toHaveTextContent("Lecteur");
    expect(screen.getByRole("heading", { name: "Ajouter un membre" })).toBeInTheDocument();
  });
});