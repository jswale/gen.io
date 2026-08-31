import { describe, expect, it } from "vitest";
import {
  generateToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from "./password";

describe("hashPassword", () => {
  it("hache un mot de passe sans le stocker en clair", () => {
    const stored = hashPassword("secret-123");
    expect(stored).not.toContain("secret-123");
    expect(stored).toContain(":");
  });

  it("vérifie un mot de passe correct", () => {
    const stored = hashPassword("mot-de-passe");
    expect(verifyPassword("mot-de-passe", stored)).toBe(true);
  });

  it("rejette un mot de passe incorrect", () => {
    const stored = hashPassword("correct");
    expect(verifyPassword("faux", stored)).toBe(false);
  });

  it("génère un sel différent à chaque fois", () => {
    expect(hashPassword("a")).not.toBe(hashPassword("a"));
  });
});

describe("hashToken", () => {
  it("produit un hash déterministe du token", () => {
    const token = generateToken();
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toBe(token);
  });
});