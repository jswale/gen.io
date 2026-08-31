import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "./Button";

describe("Button", () => {
  it("rend un bouton primaire par défaut", () => {
    render(<Button>Créer</Button>);
    const button = screen.getByRole("button", { name: "Créer" });
    expect(button).toHaveClass("btn", "btn-primary");
    expect(button).toHaveAttribute("type", "button");
  });

  it("rend une variante fantôme", () => {
    render(<Button variant="ghost">Annuler</Button>);
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveClass(
      "btn-ghost",
    );
  });

  it("applique le type transmis et propage le clic", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(
      <Button type="submit" onClick={onClick}>
        Envoyer
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Envoyer" });
    expect(button).toHaveAttribute("type", "submit");
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});