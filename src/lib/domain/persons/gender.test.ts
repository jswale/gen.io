import { describe, expect, it } from "vitest";

import { GENDERS, isGender } from "./gender";

describe("gender", () => {
  it("expose les valeurs canoniques", () => {
    expect(GENDERS.MALE).toBe("MALE");
    expect(GENDERS.FEMALE).toBe("FEMALE");
    expect(GENDERS.NONBINARY).toBe("NONBINARY");
    expect(GENDERS.UNKNOWN).toBe("UNKNOWN");
  });

  it("valide les genres", () => {
    expect(isGender("MALE")).toBe(true);
    expect(isGender("FEMALE")).toBe(true);
    expect(isGender("NONBINARY")).toBe(true);
    expect(isGender("UNKNOWN")).toBe(true);
  });

  it("rejette les valeurs inconnues", () => {
    expect(isGender("OTHER")).toBe(false);
    expect(isGender("")).toBe(false);
    expect(isGender(undefined)).toBe(false);
  });
});