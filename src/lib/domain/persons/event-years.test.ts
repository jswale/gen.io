import { describe, expect, it } from "vitest";
import { extractEventYears } from "./event-years";

describe("extractEventYears", () => {
  it("extrait l'année de naissance et de décès depuis les participations", () => {
    const years = extractEventYears([
      { event: { type: "BIRTH", date: { start: { year: 1800 } } } },
      { event: { type: "DEATH", date: { start: { year: 1870 } } } },
    ]);
    expect(years).toEqual({ birthYear: 1800, deathYear: 1870 });
  });

  it("retourne undefined pour les événements absents", () => {
    expect(extractEventYears([])).toEqual({
      birthYear: undefined,
      deathYear: undefined,
    });
  });

  it("ignore les événements d'un autre type", () => {
    const years = extractEventYears([
      { event: { type: "MARRIAGE", date: { start: { year: 1820 } } } },
    ]);
    expect(years).toEqual({ birthYear: undefined, deathYear: undefined });
  });

  it("ignore une date qui n'est pas un intervalle valide", () => {
    const years = extractEventYears([
      { event: { type: "BIRTH", date: "vers 1800" } },
    ]);
    expect(years.birthYear).toBeUndefined();
  });
});
