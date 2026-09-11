import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");

describe("globals.css — style des sélecteurs", () => {
  it("neutralise l'apparence native des selects", () => {
    expect(css).toMatch(/select\.input\s*\{/);
    expect(css).toContain("appearance: none");
    expect(css).toContain("-webkit-appearance: none");
  });

  it("définit un chevron pour les deux thèmes", () => {
    const count = css.split("--select-arrow:").length - 1;
    expect(count).toBe(2);
  });

  it("affiche le chevron dans les selects", () => {
    const rule = css.slice(css.indexOf("select.input"));
    expect(rule).toContain("background-image: var(--select-arrow)");
    expect(rule).toContain("background-position: right 0.6rem center");
  });
});