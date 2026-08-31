import { describe, expect, it } from "vitest";
import {
  CHANGE_ACTIONS,
  isChangeAction,
  isObjectStatus,
  OBJECT_STATUS,
} from "./change";

describe("change", () => {
  it("reconnaît les actions", () => {
    expect(isChangeAction(CHANGE_ACTIONS.UPDATE)).toBe(true);
    expect(isChangeAction(CHANGE_ACTIONS.RESTORE)).toBe(true);
    expect(isChangeAction("FOO")).toBe(false);
  });

  it("reconnaît les statuts d'objet", () => {
    expect(isObjectStatus(OBJECT_STATUS.ACTIVE)).toBe(true);
    expect(isObjectStatus(OBJECT_STATUS.DELETED)).toBe(true);
    expect(isObjectStatus(OBJECT_STATUS.PURGED)).toBe(true);
    expect(isObjectStatus("GONE")).toBe(false);
  });
});