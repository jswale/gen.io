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

  it("liste les arbres avec un lien vers leur page (slug)", () => {
    render(
      <TreeList
        trees={[
          { id: "1", slug: "famille-martin", name: "Famille Martin" },
          { id: "2", slug: "famille-dupont", name: "Famille Dupont" },
        ]}
      />,
    );

    expect(screen.getByTestId("tree-list")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    const link = screen.getByRole("link", { name: /Famille Martin/ });
    expect(link).toHaveAttribute("href", "/arbres/famille-martin");
    expect(screen.getByText("Famille Dupont")).toBeInTheDocument();
  });
});