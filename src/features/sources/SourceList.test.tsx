import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SourceList, type SourceListItem } from "./SourceList";

describe("SourceList", () => {
  it("affiche un message quand il n'y a aucune source", () => {
    render(<SourceList sources={[]} />);

    expect(screen.getByTestId("empty-sources")).toHaveTextContent(
      "Aucune source dans cet arbre.",
    );
    expect(screen.queryByTestId("source-list")).not.toBeInTheDocument();
  });

  it("liste les sources avec type, référence et nombre d'assertions", () => {
    const sources: SourceListItem[] = [
      {
        id: "s1",
        title: "Registre paroissial de Paris",
        type: "REGISTRY",
        reference: "GG1",
        repository: "Archives de Paris",
        assertionCount: 2,
      },
      {
        id: "s2",
        title: "Acte de baptême",
        type: "DOCUMENT",
        assertionCount: 0,
      },
    ];

    render(<SourceList sources={sources} />);

    expect(screen.getByTestId("source-list")).toBeInTheDocument();
    expect(screen.getByText("Registre paroissial de Paris")).toBeInTheDocument();
    expect(screen.getByText(/Registre · GG1 · Archives de Paris/)).toBeInTheDocument();
    expect(screen.getByText("2 assertions")).toBeInTheDocument();
    expect(screen.getByText("Acte de baptême")).toBeInTheDocument();
    expect(screen.getByText("0 assertion")).toBeInTheDocument();
  });
});