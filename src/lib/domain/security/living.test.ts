import { describe, expect, it } from "vitest";
import { isLiving } from "./living";

describe("isLiving", () => {
  it("considère vivante une personne sans mention de décès", () => {
    expect(
      isLiving({ eventTypes: ["BIRTH"], assertionPredicates: [] }),
    ).toBe(true);
  });

  it("considère décédée une personne avec un événement de décès", () => {
    expect(
      isLiving({
        eventTypes: ["BIRTH", "DEATH"],
        assertionPredicates: [],
      }),
    ).toBe(false);
  });

  it("considère décédée une personne avec une assertion de date de décès", () => {
    expect(
      isLiving({
        eventTypes: ["BIRTH"],
        assertionPredicates: ["DEATH_DATE"],
      }),
    ).toBe(false);
  });

  it("gère l'absence totale d'événements", () => {
    expect(isLiving({ eventTypes: [], assertionPredicates: [] })).toBe(true);
  });
});