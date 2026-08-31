import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { NavBar } from "./NavBar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/arbres",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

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

describe("NavBar", () => {
  it("affiche les cinq entrées de navigation", () => {
    render(<NavBar />);

    for (const label of [
      "Arbres",
      "Recherche",
      "Sources",
      "Activité",
      "Paramètres",
    ]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
  });

  it("marque la page courante comme active", () => {
    render(<NavBar />);

    expect(screen.getByRole("link", { name: "Arbres" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Recherche" })).not.toHaveAttribute(
      "aria-current",
    );
  });
});