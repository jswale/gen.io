import { describe, expect, it } from "vitest";

import { GENDERS } from "./gender";
import { genderOrDefault, parsePersonDraft } from "./person-draft";

const draftBase = {
  name: {
    givenNames: ["Marie"],
    surnameParts: ["Dupont"],
  },
};

describe("parsePersonDraft", () => {
  it("accepte un brouillon minimal", () => {
    const draft = parsePersonDraft({ name: draftBase.name });
    expect(draft).not.toBeNull();
    expect(draft?.gender).toBe(GENDERS.UNKNOWN);
    expect(draft?.birthDate).toBeUndefined();
  });

  it("accepte genre et faits de naissance", () => {
    const draft = parsePersonDraft({
      name: draftBase.name,
      gender: "FEMALE",
      birthDate: { start: { year: 1800 } },
      birthPlace: "Paris",
    });
    expect(draft?.gender).toBe(GENDERS.FEMALE);
    expect(draft?.birthDate).toEqual({ start: { year: 1800 } });
    expect(draft?.birthPlace).toBe("Paris");
  });

  it("rejette un genre inconnu", () => {
    expect(parsePersonDraft({ name: draftBase.name, gender: "OTHER" })).toBe(
      null,
    );
  });

  it("rejette un nom vide", () => {
    expect(parsePersonDraft({ name: { givenNames: [], surnameParts: [] } })).toBe(
      null,
    );
  });

  it("accepte un nom de famille absent (facultatif), tant que les prénoms sont présents", () => {
    const draft = parsePersonDraft({ name: { givenNames: ["Marie"], surnameParts: [] } });
    expect(draft).not.toBeNull();
    expect(draft?.name.surnameParts).toEqual([]);
  });

  it("rejette des prénoms absents même avec un nom de famille renseigné", () => {
    expect(
      parsePersonDraft({ name: { givenNames: [], surnameParts: ["Dupont"] } }),
    ).toBe(null);
  });

  it("rejette une date de naissance invalide", () => {
    expect(
      parsePersonDraft({ name: draftBase.name, birthDate: { start: { year: "x" } } }),
    ).toBe(null);
  });

  it("rejette une entrée non-objet", () => {
    expect(parsePersonDraft("Marie")).toBe(null);
    expect(parsePersonDraft(null)).toBe(null);
  });
});

describe("genderOrDefault", () => {
  it("ramène au genre UNKNOWN par défaut", () => {
    expect(genderOrDefault("X")).toBe(GENDERS.UNKNOWN);
    expect(genderOrDefault(undefined)).toBe(GENDERS.UNKNOWN);
    expect(genderOrDefault("MALE")).toBe(GENDERS.MALE);
  });
});