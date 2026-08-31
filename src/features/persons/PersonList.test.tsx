import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { PersonList } from "./PersonList";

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

describe("PersonList", () => {
  it("affiche un message quand l'arbre est vide", () => {
    render(<PersonList persons={[]} />);

    expect(screen.getByTestId("empty-persons")).toHaveTextContent(
      "Aucune personne dans cet arbre.",
    );
    expect(screen.queryByTestId("person-list")).not.toBeInTheDocument();
  });

  it("liste les personnes avec lien vers leur fiche (slug)", () => {
    render(
      <PersonList
        persons={[
          {
            id: "p1",
            slug: "marie-de-la-fontaine",
            displayForm: "Marie de La Fontaine",
          },
          {
            id: "p2",
            slug: "jean-garcia-lopez",
            displayForm: "Jean García López",
          },
        ]}
      />,
    );

    expect(screen.getByTestId("person-list")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    const link = screen.getByRole("link", {
      name: "Marie de La Fontaine",
    });
    expect(link).toHaveAttribute("href", "/personnes/marie-de-la-fontaine");
  });

  it("affiche la forme originale en badge quand elle diffère", () => {
    render(
      <PersonList
        persons={[
          {
            id: "p1",
            slug: "jeanne-dumont",
            displayForm: "Jeanne DUMONT",
            originalForm: "Jeanne Dumont",
          },
        ]}
      />,
    );

    expect(screen.getByText("Jeanne DUMONT")).toBeInTheDocument();
    expect(screen.getByText("Jeanne Dumont")).toBeInTheDocument();
  });
});