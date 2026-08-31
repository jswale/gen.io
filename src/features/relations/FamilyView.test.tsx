import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { FamilyView } from "./FamilyView";
import type { FamilyUnit } from "@/lib/domain/relations/family";

const a = { id: "a", slug: "alice", displayForm: "Alice Martin" };
const b = { id: "b", slug: "bob", displayForm: "Bob Martin" };
const c = { id: "c", slug: "carol", displayForm: "Carol Martin" };
const d = { id: "d", slug: "dave", displayForm: "Dave Martin" };

describe("FamilyView", () => {
  it("affiche un message quand il n'y a aucune famille", () => {
    render(<FamilyView units={[]} />);

    expect(screen.getByTestId("empty-family")).toHaveTextContent(
      "Aucune famille à afficher.",
    );
    expect(screen.queryByTestId("family-view")).not.toBeInTheDocument();
  });

  it("affiche les conjoints, les enfants et les demi-fratries", () => {
    const units: FamilyUnit[] = [
      {
        relationId: "u1",
        certainty: "HIGH",
        spouses: [a, b],
        children: [c],
        halfSiblings: [{ parentId: "b", child: d }],
      },
    ];

    render(<FamilyView units={units} />);

    expect(screen.getByTestId("family-view")).toBeInTheDocument();
    expect(screen.getByText("Alice Martin")).toBeInTheDocument();
    expect(screen.getByText("Bob Martin")).toBeInTheDocument();
    expect(screen.getByText("Carol Martin")).toBeInTheDocument();
    expect(screen.getByText("Dave Martin")).toBeInTheDocument();
    expect(screen.getByText("Enfants")).toBeInTheDocument();
    expect(screen.getByText("Demi-frères et sœurs")).toBeInTheDocument();
  });

  it("affiche la certitude dans le badge", () => {
    const units: FamilyUnit[] = [
      {
        relationId: "u1",
        certainty: "MEDIUM",
        spouses: [a, b],
        children: [],
        halfSiblings: [],
      },
    ];

    render(<FamilyView units={units} />);

    expect(screen.getByText("Certitude : Probable")).toBeInTheDocument();
  });
});