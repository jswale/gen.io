import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Card } from "./Card";
import { Badge } from "./Badge";

describe("Card", () => {
  it("rend un conteneur avec le padding par défaut", () => {
    render(<Card>Contenu</Card>);
    expect(screen.getByText("Contenu")).toHaveClass("card", "card-pad");
  });

  it("peut être rendu sans padding", () => {
    render(<Card padded={false}>Bord à bord</Card>);
    const card = screen.getByText("Bord à bord");
    expect(card).toHaveClass("card");
    expect(card).not.toHaveClass("card-pad");
  });
});

describe("Badge", () => {
  it("rend un badge accentué", () => {
    render(<Badge>Arbre</Badge>);
    expect(screen.getByText("Arbre")).toHaveClass("badge", "badge-accent");
  });
});