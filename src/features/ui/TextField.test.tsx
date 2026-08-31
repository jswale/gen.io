import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TextField } from "./TextField";

describe("TextField", () => {
  it("relie le label au champ via un identifiant unique", () => {
    render(<TextField label="Nom de l'arbre" />);
    const input = screen.getByLabelText("Nom de l'arbre");
    expect(input).toHaveClass("input");
    expect(input.tagName).toBe("INPUT");
  });

  it("affiche l'indice optionnel", () => {
    render(<TextField label="Nom" hint="Obligatoire" />);
    expect(screen.getByText("Obligatoire")).toBeInTheDocument();
  });

  it("transmet les attributs natifs", () => {
    render(
      <TextField
        label="Nom"
        placeholder="Ex. : Famille Martin"
        required
        defaultValue="Martin"
      />,
    );
    const input = screen.getByLabelText("Nom") as HTMLInputElement;
    expect(input).toHaveAttribute("placeholder", "Ex. : Famille Martin");
    expect(input).toHaveAttribute("required");
    expect(input).toHaveValue("Martin");
  });
});