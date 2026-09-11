import { describe, expect, it } from "vitest";
import { isLifeStatus, LIFE_STATUSES } from "./life-status";

describe("life-status", () => {
  it("expose les trois valeurs attendues", () => {
    expect(LIFE_STATUSES).toEqual({
      LIVING: "LIVING",
      DECEASED: "DECEASED",
      UNKNOWN: "UNKNOWN",
    });
  });

  it("reconnaît une valeur valide", () => {
    expect(isLifeStatus("DECEASED")).toBe(true);
    expect(isLifeStatus("LIVING")).toBe(true);
    expect(isLifeStatus("UNKNOWN")).toBe(true);
  });

  it("rejette les valeurs inconnues", () => {
    expect(isLifeStatus("MARRIED")).toBe(false);
    expect(isLifeStatus(undefined)).toBe(false);
    expect(isLifeStatus(null)).toBe(false);
  });
});