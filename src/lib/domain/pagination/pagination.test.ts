import { describe, expect, it } from "vitest";
import { DEFAULT_PAGE_SIZE, paginate, parsePageParams } from "./pagination";

describe("parsePageParams", () => {
  it("utilise les défauts sans paramètres", () => {
    const params = parsePageParams(new URLSearchParams());
    expect(params.take).toBe(DEFAULT_PAGE_SIZE);
    expect(params.cursor).toBeUndefined();
  });

  it("lit le curseur et borne le take", () => {
    const params = parsePageParams(new URLSearchParams("cursor=c1&take=1000"));
    expect(params.cursor).toBe("c1");
    expect(params.take).toBe(500);
  });
});

describe("paginate", () => {
  const rows = ["a", "b", "c", "d"].map((id) => ({ id, cursorKey: `k-${id}` }));

  it("retourne la première page et le curseur suivant", () => {
    const page = paginate(rows, 2);
    expect(page.items.map((r) => r.id)).toEqual(["a", "b"]);
    expect(page.nextCursor).toBe("k-b");
    expect(page.hasMore).toBe(true);
  });

  it("signale la fin quand tout est consommé", () => {
    const page = paginate(rows, 10);
    expect(page.items).toHaveLength(4);
    expect(page.nextCursor).toBeNull();
    expect(page.hasMore).toBe(false);
  });

  it("gère une liste vide", () => {
    const page = paginate([], 10);
    expect(page.items).toEqual([]);
    expect(page.hasMore).toBe(false);
  });
});