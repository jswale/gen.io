import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { createName } from "@/lib/domain/names/name";
import { PersonIdentity } from "./PersonIdentity";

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
});
