import { describe, expect, it } from "vitest";
import { buildPortability, deletionStrategy } from "./rgpd";

describe("buildPortability", () => {
  it("sérialise les données de l'utilisateur", () => {
    const json = buildPortability({
      account: { email: "a@b.com", displayName: "Jean", createdAt: "2026-01-01" },
      memberships: [{ treeId: "t1", treeName: "Famille", role: "OWNER" }],
    });
    const parsed = JSON.parse(json) as { account: { email: string } };
    expect(parsed.account.email).toBe("a@b.com");
  });
});

describe("deletionStrategy", () => {
  it("purge tout quand aucun arbre partagé", () => {
    const s = deletionStrategy(0);
    expect(s.deleteTrees).toBe(true);
  });

  it("garde les arbres partagés quand il y a collaboration", () => {
    const s = deletionStrategy(2);
    expect(s.deleteTrees).toBe(false);
  });
});