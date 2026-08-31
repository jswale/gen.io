import { describe, expect, it } from "vitest";
import {
  buildDisplayForm,
  createName,
  normalizeForSearch,
} from "./name";

describe("Name — displayForm", () => {
  it("assemble prénoms et nom simple", () => {
    expect(
      buildDisplayForm({ givenNames: ["Marie"], surnameParts: ["Martin"] }),
    ).toBe("Marie Martin");
  });

  it("gère les noms composés (parties multiples)", () => {
    expect(
      buildDisplayForm({
        givenNames: ["Jean"],
        surnameParts: ["García", "López"],
      }),
    ).toBe("Jean García López");
  });

  it("gère la particule (prefix)", () => {
    expect(
      buildDisplayForm({
        givenNames: ["Marie"],
        prefix: "de",
        surnameParts: ["La Fontaine"],
      }),
    ).toBe("Marie de La Fontaine");
  });

  it("gère le suffixe", () => {
    expect(
      buildDisplayForm({
        givenNames: ["Henri"],
        surnameParts: ["Dupont"],
        suffix: "fils",
      }),
    ).toBe("Henri Dupont fils");
  });

  it("gère prénoms multiples", () => {
    expect(
      buildDisplayForm({
        givenNames: ["Marie", "Jeanne"],
        surnameParts: ["Durand"],
      }),
    ).toBe("Marie Jeanne Durand");
  });

  it("ignore les parties vides", () => {
    expect(
      buildDisplayForm({
        givenNames: ["  Marie  ", ""],
        surnameParts: [" ", "Martin"],
      }),
    ).toBe("Marie Martin");
  });

  it("retombe sur la forme originale si aucun élément structuré", () => {
    expect(
      buildDisplayForm({
        givenNames: [],
        surnameParts: [],
        originalForm: "MARIE DE LA FONTAINE",
      }),
    ).toBe("MARIE DE LA FONTAINE");
  });
});

describe("Name — createName", () => {
  it("génère displayForm et forme normalisée", () => {
    const name = createName({
      givenNames: ["Marie"],
      prefix: "de",
      surnameParts: ["La Fontaine"],
    });

    expect(name.displayForm).toBe("Marie de La Fontaine");
    expect(name.originalForm).toBeUndefined();
  });

  it("conserve la forme originale sans la modifier", () => {
    const name = createName({
      givenNames: ["Jeanne"],
      surnameParts: ["DUMONT"],
      originalForm: "Jeanne Dumont",
    });

    expect(name.originalForm).toBe("Jeanne Dumont");
    expect(name.displayForm).toBe("Jeanne DUMONT");
  });
});

describe("Name — normalizeForSearch", () => {
  it("insensible à la casse et aux accents", () => {
    expect(normalizeForSearch("Élodie Dupont")).toBe("elodie dupont");
  });

  it("traite les ligatures œ", () => {
    expect(normalizeForSearch("François Œillet")).toBe("francois oeillet");
  });

  it("supprime la ponctuation tout en gardant apostrophes et tirets", () => {
    expect(normalizeForSearch("Jean-Baptiste d'Aumont, dit le Jeune")).toBe(
      "jean-baptiste d'aumont dit le jeune",
    );
  });

  it("comprime les espaces multiples", () => {
    expect(normalizeForSearch("  Marie    Martin  ")).toBe("marie martin");
  });
});