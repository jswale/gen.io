import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { createName } from "@/lib/domain/names/name";
import { PersonIdentity } from "./PersonIdentity";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

describe("PersonIdentity", () => {
  it("affiche le nom affiché et la forme originale", () => {
    const name = createName({
      givenNames: ["Marie"],
      prefix: "de",
      surnameParts: ["La Fontaine"],
      originalForm: "Marie de la Fontaine",
    });

    render(<PersonIdentity name={name} />);

    expect(screen.getByText("Marie de La Fontaine")).toBeInTheDocument();
    expect(screen.getByText("Marie de la Fontaine")).toBeInTheDocument();
  });

  it("affiche le badge personne vivante quand living", () => {
    const name = createName({
      givenNames: ["Marie"],
      surnameParts: ["La Fontaine"],
    });

    render(<PersonIdentity name={name} living />);

    expect(screen.getByText("Personne vivante")).toBeInTheDocument();
  });
});