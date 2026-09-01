import { describe, expect, it } from "vitest";
import { isNotificationType, NOTIFICATION_TYPES } from "./collaboration";

describe("collaboration", () => {
  it("reconnaît les types de notification", () => {
    expect(isNotificationType(NOTIFICATION_TYPES.INVITATION)).toBe(true);
    expect(isNotificationType(NOTIFICATION_TYPES.SECURITY_ALERT)).toBe(true);
    expect(isNotificationType("SPAM")).toBe(false);
  });
});