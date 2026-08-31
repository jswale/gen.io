import { describe, expect, it } from "vitest";
import { isPlaceType, PLACE_TYPES } from "./place";

describe("isPlaceType", () => {
  it("accepte les types standards", () => {
    expect(isPlaceType(PLACE_TYPES.CITY)).toBe(true);
    expect(isPlaceType(PLACE_TYPES.VILLAGE)).toBe(true);
    expect(isPlaceType(PLACE_TYPES.OTHER)).toBe(true);
  });

  it("rejette un type inconnu", () => {
    expect(isPlaceType("MUNICIPALITY")).toBe(false);
  });
});