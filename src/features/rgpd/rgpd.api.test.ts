import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { GET as portability, DELETE as deleteAccount } from "@/app/api/v1/rgpd/route";
import { createTestUser } from "@/test/auth-helper";

let token = "";
let userId = "";

describe("API v1 — RGPD", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.activity.deleteMany();
    await prisma.notification.deleteMany();
    await prisma.comment.deleteMany();
    await prisma.import.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("exporte les données de l'utilisateur (portabilité)", async () => {
    const response = await portability(
      new NextRequest("http://localhost/api/v1/rgpd/portability", {
        headers: { Cookie: `genio_session=${token}` },
      }),
    );
    expect(response.status).toBe(200);
    const text = await response.text();
    const parsed = JSON.parse(text) as { account: { email: string } };
    expect(parsed.account.email).toBeTruthy();
  });

  it("supprime le compte sans détruire les arbres partagés", async () => {
    const collaborator = await createTestUser();
    const tree = await prisma.tree.create({
      data: {
        name: "Famille",
        slug: `famille-${Date.now()}`,
        treeMembers: {
          create: [
            { userId, role: "OWNER" },
            { userId: collaborator.user.id, role: "READER" },
          ],
        },
      },
    });

    const response = await deleteAccount(
      new NextRequest("http://localhost/api/v1/rgpd", {
        method: "DELETE",
        headers: { Cookie: `genio_session=${token}` },
      }),
    );
    const body = (await response.json()) as {
      ok: boolean;
      treesDeleted: boolean;
    };
    expect(body.ok).toBe(true);
    expect(body.treesDeleted).toBe(false);

    // l'arbre partagé reste (l'autre membre existe toujours)
    expect(await prisma.tree.findUnique({ where: { id: tree.id } })).toBeTruthy();
    expect(await prisma.user.count()).toBe(1); // seul le collaborateur reste
  });

  it("purge les arbres orphelins quand aucun partage", async () => {
    const tree = await prisma.tree.create({
      data: {
        name: "Seul",
        slug: `seul-${Date.now()}`,
        treeMembers: { create: [{ userId, role: "OWNER" }] },
      },
    });

    const response = await deleteAccount(
      new NextRequest("http://localhost/api/v1/rgpd", {
        method: "DELETE",
        headers: { Cookie: `genio_session=${token}` },
      }),
    );
    const body = (await response.json()) as { treesDeleted: boolean };
    expect(body.treesDeleted).toBe(true);
    expect(await prisma.tree.findUnique({ where: { id: tree.id } })).toBeNull();
  });
});