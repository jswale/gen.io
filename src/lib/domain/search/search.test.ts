import { describe, expect, it } from "vitest";
import { matchesFilters, matchScore, tokenize } from "./search";

describe("tokenize", () => {
  it("normalise et découpe la requête", () => {
    expect(tokenize("Marie de La Fontaine")).toEqual([
      "marie",
      "de",
      "la",
      "fontaine",
    ]);
  });
});

describe("matchScore", () => {
  it("renvoie 1 quand tous les tokens matchent", () => {
    expect(matchScore("jean martin", "Jean Baptiste Martin")).toBe(1);
  });

  it("tolère les accents et la casse", () => {
    expect(matchScore("elodie dupont", "Élodie DUPONT")).toBe(1);
  });

  it("renvoie un score partiel selon les tokens", () => {
    expect(matchScore("jean pierre", "Jean Martin")).toBe(0.5);
  });

  it("renvoie 0 si aucun token ne matche", () => {
    expect(matchScore("inconnu", "Jean Martin")).toBe(0);
  });
});

describe("matchesFilters", () => {
  it("filtre par nom, lieu, date et profession", () => {
    const record = {
      name: "Jean Martin",
      date: "vers 1800",
      place: "Paris",
      occupation: "Forgeron",
    };
    expect(matchesFilters({ query: "", name: "jean" }, record)).toBe(true);
    expect(matchesFilters({ query: "", place: "lyon" }, record)).toBe(false);
    expect(matchesFilters({ query: "", occupation: "forgeron" }, record)).toBe(true);
    expect(matchesFilters({ query: "", date: "1810" }, record)).toBe(false);
  });
});