import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { TreeList } from "./TreeList";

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

describe("TreeList", () => {
  it("affiche un message quand aucun arbre n'existe", () => {
    render(<TreeList trees={[]} />);

    expect(screen.getByTestId("empty-trees")).toHaveTextContent(
      "Aucun arbre pour le moment.",
    );
    expect(screen.queryByTestId("tree-list")).not.toBeInTheDocument();
  });

  it("liste les arbres avec un lien vers leur page", () => {
    render(
      <TreeList
        trees={[
          { id: "1", name: "Famille Martin" },
          { id: "2", name: "Famille Dupont" },
        ]}
      />,
    );

    expect(screen.getByTestId("tree-list")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    const link = screen.getByRole("link", { name: /Famille Martin/ });
    expect(link).toHaveAttribute("href", "/arbres/1");
    expect(screen.getByText("Famille Dupont")).toBeInTheDocument();
  });
});