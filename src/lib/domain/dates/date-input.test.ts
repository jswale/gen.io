import { describe, expect, it } from "vitest";
import { parseDateText, formatDateValueForInput } from "./date-input";

describe("parseDateText", () => {
  it("accepte une date vide", () => {
    expect(parseDateText("")).toEqual({ ok: true, value: undefined });
  });

  it("accepte une date valide jj/mm/aaaa", () => {
    expect(parseDateText("05/03/1928")).toEqual({
      ok: true,
      value: { year: 1928, month: 3, day: 5 },
    });
  });

  it("accepte un mois/année", () => {
    expect(parseDateText("05/1928")).toEqual({
      ok: true,
      value: { year: 1928, month: 5 },
    });
  });

  it("accepte une année seule", () => {
    expect(parseDateText("1928")).toEqual({ ok: true, value: { year: 1928 } });
  });

  it("refuse un format incorrect", () => {
    expect(parseDateText("1928-03-05")).toEqual({ ok: false });
    expect(parseDateText("03/28")).toEqual({ ok: false });
  });

  it("refuse une date calendaire impossible", () => {
    expect(parseDateText("30/02/1928")).toEqual({ ok: false });
    expect(parseDateText("32/01/1928")).toEqual({ ok: false });
    expect(parseDateText("05/13/1928")).toEqual({ ok: false });
    expect(parseDateText("13/1928")).toEqual({ ok: false });
  });

  it("accepte le 29 février une année bissextile", () => {
    expect(parseDateText("29/02/2000")).toEqual({
      ok: true,
      value: { year: 2000, month: 2, day: 29 },
    });
  });
});

describe("formatDateValueForInput", () => {
  it("retourne une chaîne vide sans valeur", () => {
    expect(formatDateValueForInput(undefined)).toBe("");
  });

  it("formate une année seule", () => {
    expect(formatDateValueForInput({ year: 1928 })).toBe("1928");
  });

  it("formate un mois/année, sur deux chiffres", () => {
    expect(formatDateValueForInput({ year: 1928, month: 3 })).toBe("03/1928");
  });

  it("formate un jour/mois/année complet, sur deux chiffres", () => {
    expect(formatDateValueForInput({ year: 1928, month: 3, day: 5 })).toBe("05/03/1928");
  });
});
