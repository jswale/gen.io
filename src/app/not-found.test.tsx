import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import NotFound from "./not-found";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe("NotFound (404)", () => {
  it("affiche le statut, le titre et le corps bilingue", () => {
    render(<NotFound />);

    expect(screen.getByText("404")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Page introuvable" })).toBeInTheDocument();
    expect(
      screen.getByText(/La page que vous cherchez n'existe pas/),
    ).toBeInTheDocument();
  });

  it("propose un retour vers les arbres et l'accueil", () => {
    render(<NotFound />);

    expect(screen.getByRole("link", { name: "Voir mes arbres" })).toHaveAttribute(
      "href",
      "/trees",
    );
    expect(screen.getByRole("link", { name: "Retour à l'accueil" })).toHaveAttribute(
      "href",
      "/login",
    );
  });
});