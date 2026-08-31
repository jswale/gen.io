import { describe, expect, it } from "vitest";
import {
  compareDateValue,
  formatDateRange,
  formatDateValue,
  isDateRange,
  isDateValue,
  rangeSortKey,
} from "./date";

describe("isDateValue", () => {
  it("accepte une date complète", () => {
    expect(isDateValue({ year: 1800, month: 3, day: 5 })).toBe(true);
  });

  it("accepte une année seule", () => {
    expect(isDateValue({ year: 1800 })).toBe(true);
  });

  it("accepte une date approximative", () => {
    expect(isDateValue({ year: 1800, approximate: true })).toBe(true);
    expect(isDateValue({ year: 1800, qualifier: "before" })).toBe(true);
  });

  it("rejette une année non entière ou un mois hors bornes", () => {
    expect(isDateValue({ year: 1800.5 })).toBe(false);
    expect(isDateValue({ year: 1800, month: 13 })).toBe(false);
    expect(isDateValue({ year: 1800, day: 0 })).toBe(false);
  });

  it("rejette un qualifier inconnu", () => {
    expect(isDateValue({ year: 1800, qualifier: "bizarre" })).toBe(false);
  });
});

describe("isDateRange", () => {
  it("accepte un intervalle avec début et fin", () => {
    expect(
      isDateRange({ start: { year: 1800 }, end: { year: 1815 } }),
    ).toBe(true);
  });

  it("accepte un début seul", () => {
    expect(isDateRange({ start: { year: 1800 } })).toBe(true);
  });

  it("rejette une valeur vide ou invalide", () => {
    expect(isDateRange({})).toBe(false);
    expect(isDateRange({ start: { year: "x" as never } })).toBe(false);
  });
});

describe("formatDateValue", () => {
  it("formate une année", () => {
    expect(formatDateValue({ year: 1800 })).toBe("1800");
  });

  it("formate mois + année", () => {
    expect(formatDateValue({ year: 1800, month: 3 })).toBe("mars 1800");
  });

  it("formate jour + mois + année", () => {
    expect(formatDateValue({ year: 1800, month: 3, day: 5 })).toBe(
      "5 mars 1800",
    );
  });

  it("formate une date approximative", () => {
    expect(formatDateValue({ year: 1800, approximate: true })).toBe("vers 1800");
  });

  it("formate avant/après", () => {
    expect(formatDateValue({ year: 1800, qualifier: "before" })).toBe(
      "avant 1800",
    );
    expect(formatDateValue({ year: 1800, qualifier: "after" })).toBe(
      "après 1800",
    );
  });
});

describe("formatDateRange", () => {
  it("formate un intervalle complet", () => {
    expect(
      formatDateRange({ start: { year: 1800 }, end: { year: 1815 } }),
    ).toBe("1800 – 1815");
  });

  it("formate un début seul", () => {
    expect(formatDateRange({ start: { year: 1800 } })).toBe("1800");
  });
});

describe("compareDateValue / rangeSortKey", () => {
  it("ordonne les années", () => {
    expect(compareDateValue({ year: 1800 }, { year: 1810 })).toBeLessThan(0);
    expect(compareDateValue({ year: 1810 }, { year: 1800 })).toBeGreaterThan(0);
  });

  it("compare au mois et au jour près", () => {
    expect(
      compareDateValue({ year: 1800, month: 3 }, { year: 1800, month: 5 }),
    ).toBeLessThan(0);
    expect(
      compareDateValue(
        { year: 1800, month: 3, day: 5 },
        { year: 1800, month: 3, day: 7 },
      ),
    ).toBeLessThan(0);
  });

  it("trie les intervalles par début", () => {
    const early = { start: { year: 1790 }, end: { year: 1800 } };
    const late = { start: { year: 1800 } };
    expect(rangeSortKey(early)).toBeLessThan(rangeSortKey(late));
  });
});