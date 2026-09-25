import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Changelog, parseChangelog } from "./Changelog";

const SOURCE = `# Changelog

## [0.2.0] — 2026-09-01

### Ajouté

- **Gras** et \`code\` dans une puce
  qui continue sur la ligne suivante.
- Seconde puce.

Un paragraphe.
`;

describe("Changelog", () => {
  it("parse titres, listes (avec continuation) et paragraphes", () => {
    expect(parseChangelog(SOURCE)).toEqual([
      { kind: "h2", text: "[0.2.0] — 2026-09-01" },
      { kind: "h3", text: "Ajouté" },
      {
        kind: "ul",
        items: [
          "**Gras** et `code` dans une puce qui continue sur la ligne suivante.",
          "Seconde puce.",
        ],
      },
      { kind: "p", text: "Un paragraphe." },
    ]);
  });

  it("rend le HTML correspondant", () => {
    render(<Changelog source={SOURCE} />);
    expect(screen.getByRole("heading", { level: 2, name: /0\.2\.0/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Ajouté" })).toBeInTheDocument();
    expect(screen.getByText("Gras").tagName).toBe("STRONG");
    expect(screen.getByText("code").tagName).toBe("CODE");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
