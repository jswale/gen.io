import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RgpdPanel } from "./RgpdPanel";

describe("RgpdPanel", () => {
  it("affiche les options portabilité et suppression", () => {
    render(<RgpdPanel />);

    expect(screen.getByText("Export de mes données")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Supprimer mon compte" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Supprimer mon compte" })).toBeInTheDocument();
  });

  it("confirme la suppression en deux temps", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<RgpdPanel />);

    await user.click(screen.getByRole("button", { name: "Supprimer mon compte" }));
    expect(
      screen.getByRole("button", { name: "Confirmer la suppression" }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Confirmer la suppression" }),
    );
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/rgpd", { method: "DELETE" });
  });
});