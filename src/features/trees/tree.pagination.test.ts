import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { GET } from "@/app/api/v1/trees/[id]/persons/route";
import { createTestTree, createTestUser } from "@/test/auth-helper";

let token = "";
let userId = "";

describe("API v1 — arbre paginé", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("retourne la première page avec un curseur", async () => {
    const tree = await createTestTree(userId);
    for (let i = 0; i < 5; i += 1) {
      await prisma.person.create({
        data: {
          name: {
            givenNames: [`P${i}`],
            surnameParts: ["Test"],
            displayForm: `P${i} Test`,
            normalized: `p${i} test`,
          },
          slug: `p${i}-${Date.now()}-${i}`,
          memberships: { create: [{ treeId: tree.id }] },
        },
      });
    }

    const response = await GET(
      new NextRequest(
        `http://localhost/api/v1/trees/${tree.id}/persons?take=2`,
        { headers: { Cookie: `genio_session=${token}` } },
      ),
      { params: Promise.resolve({ id: tree.id }) },
    );
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      persons: { name: { displayForm: string } }[];
      nextCursor: string | null;
      hasMore: boolean;
    };
    expect(body.persons).toHaveLength(2);
    expect(body.nextCursor).toBeTruthy();
    expect(body.hasMore).toBe(true);
  });

  it("parcourt toutes les pages jusqu'à la fin", async () => {
    const tree = await createTestTree(userId);
    for (let i = 0; i < 7; i += 1) {
      await prisma.person.create({
        data: {
          name: {
            givenNames: [`P${i}`],
            surnameParts: ["Test"],
            displayForm: `P${i} Test`,
            normalized: `p${i} test`,
          },
          slug: `p${i}-${Date.now()}-${i}`,
          memberships: { create: [{ treeId: tree.id }] },
        },
      });
    }

    const seen = new Set<string>();
    let cursor: string | null = null;
    let iterations = 0;
    do {
      const url = `http://localhost/api/v1/trees/${tree.id}/persons?take=3${
        cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""
      }`;
      const response = await GET(
        new NextRequest(url, { headers: { Cookie: `genio_session=${token}` } }),
        { params: Promise.resolve({ id: tree.id }) },
      );
      const body = (await response.json()) as {
        persons: { id: string }[];
        nextCursor: string | null;
        hasMore: boolean;
      };
      body.persons.forEach((p) => seen.add(p.id));
      cursor = body.nextCursor;
      iterations += 1;
    } while (cursor !== null && iterations < 10);

    expect(seen.size).toBe(7);
  });

  it("exige l'authentification", async () => {
    const tree = await createTestTree(userId);
    const response = await GET(
      new NextRequest(`http://localhost/api/v1/trees/${tree.id}/persons`),
      { params: Promise.resolve({ id: tree.id }) },
    );
    expect(response.status).toBe(401);
  });
});