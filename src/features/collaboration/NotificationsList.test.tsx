import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotificationsList } from "./NotificationsList";

describe("NotificationsList", () => {
  it("liste les notifications et marque comme lue", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          notifications: [
            { id: "n1", type: "COLLABORATION", title: "Bienvenue", read: false, createdAt: "" },
          ],
        }),
      }),
    );

    const user = userEvent.setup();
    render(<NotificationsList />);

    await waitFor(() => {
      expect(screen.getByText("Bienvenue")).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: "Marquer comme lue" }));
    // le bouton disparaît après lecture
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Marquer comme lue" }),
      ).not.toBeInTheDocument();
    });
  });

  it("affiche un message vide", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ notifications: [] }),
      }),
    );

    render(<NotificationsList />);

    await waitFor(() => {
      expect(screen.getByText("Aucune notification.")).toBeInTheDocument();
    });
  });
});