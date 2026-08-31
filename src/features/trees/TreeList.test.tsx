import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TreeList } from "./TreeList";

describe("TreeList", () => {
  it("affiche un message quand aucun arbre n'existe", () => {
    render(<TreeList trees={[]} />);

    expect(screen.getByTestId("empty-trees")).toHaveTextContent(
      "Aucun arbre pour le moment.",
    );
    expect(screen.queryByTestId("tree-list")).not.toBeInTheDocument();
  });

  it("liste les arbres", () => {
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
    expect(screen.getByText("Famille Martin")).toBeInTheDocument();
    expect(screen.getByText("Famille Dupont")).toBeInTheDocument();
  });
});