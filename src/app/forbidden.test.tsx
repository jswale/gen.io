import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import Forbidden from "./forbidden";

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

describe("Forbidden (403)", () => {
  it("affiche le statut, le titre et le corps", () => {
    render(<Forbidden />);

    expect(screen.getByText("403")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Accès refusé" })).toBeInTheDocument();
    expect(
      screen.getByText(/Vous n'avez pas les droits/),
    ).toBeInTheDocument();
  });

  it("propose un retour vers les arbres et l'accueil", () => {
    render(<Forbidden />);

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