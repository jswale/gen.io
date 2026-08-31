import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/trees/route";
import {
  DELETE as deleteTree,
  PATCH as restoreTree,
} from "@/app/api/v1/trees/[id]/route";
import {
  createTestTree,
  createTestUser,
  authedRequest,
  authedGet,
} from "@/test/auth-helper";

let token = "";
let userId = "";

describe("API v1 — trees", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.change.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("liste les arbres existants", async () => {
    await prisma.tree.create({
      data: {
        name: "Famille Test",
        slug: "famille-test",
        treeMembers: { create: [{ userId, role: "OWNER" }] },
      },
    });

    const response = await GET(authedGet("http://localhost/api/v1/trees", token));
    expect(response.status).toBe(200);

    const body = (await response.json()) as { trees: { name: string }[] };
    expect(body.trees).toHaveLength(1);
    expect(body.trees[0].name).toBe("Famille Test");
  });

  it("ne liste que les arbres dont on est membre", async () => {
    const other = await createTestUser();
    await createTestTree(other.user.id);

    const response = await GET(authedGet("http://localhost/api/v1/trees", token));
    const body = (await response.json()) as { trees: unknown[] };
    expect(body.trees).toHaveLength(0);
  });

  it("crée un arbre valide avec un slug lisible", async () => {
    const response = await POST(
      authedRequest("http://localhost/api/v1/trees", token, {
        name: "Famille Martin",
      }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      tree: { id: string; name: string; slug: string };
    };
    expect(body.tree.name).toBe("Famille Martin");
    expect(body.tree.slug).toBe("famille-martin");
    expect(await prisma.tree.count()).toBe(1);
  });

  it("rend le créateur propriétaire (OWNER)", async () => {
    await POST(
      authedRequest("http://localhost/api/v1/trees", token, {
        name: "Famille Martin",
      }),
    );
    const member = await prisma.treeMember.findFirst({
      where: { userId },
    });
    expect(member?.role).toBe("OWNER");
  });

  it("enregistre un Change CREATE à la création", async () => {
    await POST(
      authedRequest("http://localhost/api/v1/trees", token, {
        name: "Famille Martin",
      }),
    );
    expect(await prisma.change.count()).toBe(1);
  });

  it("désambiguïse les slugs identiques (-2, -3)", async () => {
    await POST(
      authedRequest("http://localhost/api/v1/trees", token, {
        name: "Famille Martin",
      }),
    );

    const response = await POST(
      authedRequest("http://localhost/api/v1/trees", token, {
        name: "Famille Martin",
      }),
    );
    expect(response.status).toBe(201);
    const body = (await response.json()) as { tree: { slug: string } };
    expect(body.tree.slug).toBe("famille-martin-2");
  });

  it("rejette un arbre sans nom", async () => {
    const response = await POST(
      authedRequest("http://localhost/api/v1/trees", token, { name: "   " }),
    );
    expect(response.status).toBe(400);
    expect(await prisma.tree.count()).toBe(0);
  });

  it("exige l'authentification", async () => {
    const response = await POST(
      new NextRequest("http://localhost/api/v1/trees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "X" }),
      }),
    );
    expect(response.status).toBe(401);
  });

  it("supprime logiquement un arbre puis le restaure", async () => {
    const created = await POST(
      authedRequest("http://localhost/api/v1/trees", token, {
        name: "Famille Martin",
      }),
    );
    const tree = (await created.json()) as { tree: { id: string } };

    const deleted = await deleteTree(
      authedGet("http://localhost/api/v1/trees/" + tree.tree.id, token),
      { params: Promise.resolve({ id: tree.tree.id }) },
    );
    expect(deleted.status).toBe(200);

    const inCorbeille = await prisma.tree.findUnique({
      where: { id: tree.tree.id },
    });
    expect(inCorbeille?.status).toBe("DELETED");
    expect(inCorbeille?.deletedAt).toBeTruthy();

    const activeList = await GET(authedGet("http://localhost/api/v1/trees", token));
    const activeBody = (await activeList.json()) as { trees: unknown[] };
    expect(activeBody.trees).toHaveLength(0);

    const trashList = await GET(
      authedGet("http://localhost/api/v1/trees?deleted=1", token),
    );
    const trashBody = (await trashList.json()) as {
      trees: { id: string; status: string }[];
    };
    expect(trashBody.trees).toHaveLength(1);
    expect(trashBody.trees[0].status).toBe("DELETED");

    const restored = await restoreTree(
      authedGet("http://localhost/api/v1/trees/" + tree.tree.id, token),
      { params: Promise.resolve({ id: tree.tree.id }) },
    );
    expect(restored.status).toBe(200);

    const active = await prisma.tree.findUnique({
      where: { id: tree.tree.id },
    });
    expect(active?.status).toBe("ACTIVE");
    expect(active?.deletedAt).toBeNull();

    const changes = await prisma.change.findMany({
      where: { objectType: "TREE", objectId: tree.tree.id },
      orderBy: { createdAt: "asc" },
    });
    expect(changes.map((c) => c.action)).toEqual(["CREATE", "DELETE", "RESTORE"]);
  });

  it("ne restaure pas un arbre déjà actif", async () => {
    const tree = await createTestTree(userId);
    const restored = await restoreTree(
      authedGet("http://localhost/api/v1/trees/" + tree.id, token),
      { params: Promise.resolve({ id: tree.id }) },
    );
    expect(restored.status).toBe(400);
  });
});