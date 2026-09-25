import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Footer } from "./Footer";

describe("Footer", () => {
  it("reste compact : ni devise ni liens de navigation", () => {
    render(<Footer />);

    const footer = screen.getByRole("contentinfo");
    expect(footer).not.toHaveTextContent("Chaque génération est une branche");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("affiche l'année courante dans le copyright", () => {
    render(<Footer />);
    const year = String(new Date().getFullYear());
    expect(screen.getByText(new RegExp(`© ${year} Racines`))).toBeInTheDocument();
  });

  it("traduit le copyright en anglais", () => {
    render(<Footer locale="en" />);
    expect(screen.getByText(/grown with care/)).toBeInTheDocument();
  });

  it("masque les ornements végétaux aux technologies d'assistance", () => {
    const { container } = render(<Footer />);
    const svgs = container.querySelectorAll("svg");
    expect(svgs.length).toBeGreaterThan(0);
    svgs.forEach((svg) => expect(svg).toHaveAttribute("aria-hidden", "true"));
  });
});
