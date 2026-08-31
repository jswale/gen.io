import { describe, expect, it } from "vitest";
import {
  ASSERTION_CONFIDENCE,
  ASSERTION_PREDICATES,
  confidenceLabel,
  isAssertionConfidence,
  isAssertionPredicate,
  isSourceType,
  SOURCE_TYPES,
} from "./source";

describe("isSourceType", () => {
  it("accepte les types standards", () => {
    expect(isSourceType(SOURCE_TYPES.REGISTRY)).toBe(true);
    expect(isSourceType(SOURCE_TYPES.BOOK)).toBe(true);
    expect(isSourceType(SOURCE_TYPES.OTHER)).toBe(true);
  });

  it("rejette un type inconnu", () => {
    expect(isSourceType("ARCHIVE")).toBe(false);
  });
});

describe("isAssertionPredicate", () => {
  it("accepte les prédicats connus", () => {
    expect(isAssertionPredicate(ASSERTION_PREDICATES.BIRTH_DATE)).toBe(true);
    expect(isAssertionPredicate(ASSERTION_PREDICATES.OCCUPATION)).toBe(true);
  });

  it("rejette un prédicat inconnu", () => {
    expect(isAssertionPredicate("RESIDENCE_ADDRESS")).toBe(false);
  });
});

describe("isAssertionConfidence / confidenceLabel", () => {
  it("accepte les niveaux connus", () => {
    expect(isAssertionConfidence(ASSERTION_CONFIDENCE.LOW)).toBe(true);
    expect(isAssertionConfidence(ASSERTION_CONFIDENCE.HIGH)).toBe(true);
  });

  it("rejette un niveau inconnu", () => {
    expect(isAssertionConfidence("CERTAIN")).toBe(false);
  });

  it("formate les libellés", () => {
    expect(confidenceLabel(ASSERTION_CONFIDENCE.LOW)).toBe("Basse confiance");
    expect(confidenceLabel(ASSERTION_CONFIDENCE.HIGH)).toBe("Fiable");
    expect(confidenceLabel(ASSERTION_CONFIDENCE.UNKNOWN)).toBe("Inconnue");
  });
});