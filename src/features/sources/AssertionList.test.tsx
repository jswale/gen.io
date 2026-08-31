import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AssertionList, type AssertionView } from "./AssertionList";

describe("AssertionList", () => {
  it("affiche un message quand il n'y a aucune assertion", () => {
    render(<AssertionList assertions={[]} />);

    expect(screen.getByTestId("empty-assertions")).toHaveTextContent(
      "Aucune assertion sourcée pour cette personne.",
    );
    expect(screen.queryByTestId("assertion-list")).not.toBeInTheDocument();
  });

  it("affiche la valeur, la confiance et la source", () => {
    const assertions: AssertionView[] = [
      {
        id: "1",
        predicate: "BIRTH_DATE",
        value: "vers 1800",
        confidence: "LOW",
        source: { id: "s1", title: "Registre paroissial" },
        citation: { id: "c1", location: "folio 12" },
      },
    ];

    render(<AssertionList assertions={assertions} />);

    expect(screen.getByText("Date de naissance")).toBeInTheDocument();
    expect(screen.getByText("vers 1800")).toBeInTheDocument();
    expect(screen.getByText("Basse confiance")).toBeInTheDocument();
    expect(screen.getByText("Registre paroissial")).toBeInTheDocument();
    expect(screen.getByText(/folio 12/)).toBeInTheDocument();
  });

  it("signale les contradictions quand plusieurs valeurs existent", () => {
    const assertions: AssertionView[] = [
      {
        id: "1",
        predicate: "BIRTH_DATE",
        value: "vers 1800",
        confidence: "LOW",
        source: { id: "s1", title: "Registre paroissial" },
      },
      {
        id: "2",
        predicate: "BIRTH_DATE",
        value: "3 mars 1800",
        confidence: "HIGH",
        source: { id: "s2", title: "Acte de baptême" },
      },
    ];

    render(<AssertionList assertions={assertions} />);

    // les deux valeurs sont conservées
    expect(screen.getByText("vers 1800")).toBeInTheDocument();
    expect(screen.getByText("3 mars 1800")).toBeInTheDocument();
    // badge de contradiction
    expect(screen.getByText("Contradiction")).toBeInTheDocument();
    // les deux sources apparaissent
    expect(screen.getByText("Registre paroissial")).toBeInTheDocument();
    expect(screen.getByText("Acte de baptême")).toBeInTheDocument();
  });

  it("affiche les notes", () => {
    const assertions: AssertionView[] = [
      {
        id: "1",
        predicate: "OCCUPATION",
        value: "Forgeron",
        confidence: "MEDIUM",
        source: { id: "s1", title: "Recensement" },
        notes: "orthographe variable",
      },
    ];

    render(<AssertionList assertions={assertions} />);

    expect(screen.getByText("orthographe variable")).toBeInTheDocument();
  });
});