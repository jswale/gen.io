import { describe, expect, it } from "vitest";

import { isTreeVisibility, TREE_VISIBILITY, type TreeVisibility } from "./tree";

describe("tree visibility", () => {
  it("reconnaît les visibilités valides", () => {
    expect(isTreeVisibility("PRIVATE")).toBe(true);
    expect(isTreeVisibility("PUBLIC")).toBe(true);
  });

  it("rejette les valeurs inconnues", () => {
    expect(isTreeVisibility("OPEN")).toBe(false);
    expect(isTreeVisibility("")).toBe(false);
    expect(isTreeVisibility(undefined)).toBe(false);
  });

  it("expose les constantes typées", () => {
    const value: TreeVisibility = TREE_VISIBILITY.PUBLIC;
    expect(value).toBe("PUBLIC");
  });
});