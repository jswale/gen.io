import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeToggle } from "./ThemeToggle";

describe("ThemeToggle", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("data-theme");
    localStorage.clear();
  });

  it("affiche l'état courant et l'action inverse", () => {
    render(<ThemeToggle />);

    expect(screen.getByRole("button", { name: "Activer le thème sombre" }))
      .toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Activer le thème sombre" }))
      .toHaveAttribute("aria-pressed", "false");
  });

  it("bascule vers le sombre, met à jour l'attribut et persiste", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);

    await user.click(
      screen.getByRole("button", { name: "Activer le thème sombre" }),
    );

    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(localStorage.getItem("theme")).toBe("dark");
    expect(
      screen.getByRole("button", { name: "Activer le thème clair" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("démarre en sombre si la préférence est persistée", () => {
    localStorage.setItem("theme", "dark");
    render(<ThemeToggle />);

    expect(
      screen.getByRole("button", { name: "Activer le thème clair" }),
    ).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });
});