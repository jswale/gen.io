import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/trees/route";
import { DELETE as deleteTree, PATCH as patchTree } from "@/app/api/v1/trees/[id]/route";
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

  it("supprime définitivement un arbre (pas de corbeille)", async () => {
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

    const gone = await prisma.tree.findUnique({
      where: { id: tree.tree.id },
    });
    expect(gone).toBeNull();

    const activeList = await GET(authedGet("http://localhost/api/v1/trees", token));
    const activeBody = (await activeList.json()) as { trees: unknown[] };
    expect(activeBody.trees).toHaveLength(0);
  });

  it("refuse de supprimer un arbre déjà supprimé (la suppression a aussi retiré l'appartenance)", async () => {
    const tree = await createTestTree(userId);
    await deleteTree(
      authedGet("http://localhost/api/v1/trees/" + tree.id, token),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const secondDelete = await deleteTree(
      authedGet("http://localhost/api/v1/trees/" + tree.id, token),
      { params: Promise.resolve({ id: tree.id }) },
    );
    expect(secondDelete.status).toBe(403);
  });

  function rename(treeId: string, body: unknown, as = token) {
    return patchTree(
      new NextRequest(`http://localhost/api/v1/trees/${treeId}`, {
        method: "PATCH",
        headers: { Cookie: `genio_session=${as}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id: treeId }) },
    );
  }

  it("renomme un arbre sans changer son slug et trace le changement", async () => {
    const tree = await createTestTree(userId);

    const response = await rename(tree.id, { name: "  Famille Dupré  " });
    expect(response.status).toBe(200);

    const updated = await prisma.tree.findUnique({ where: { id: tree.id } });
    expect(updated?.name).toBe("Famille Dupré");
    expect(updated?.slug).toBe(tree.slug);

    const change = await prisma.change.findFirst({
      where: { objectId: tree.id, action: "UPDATE" },
    });
    expect(change).not.toBeNull();
  });

  it("change le slug de l'arbre (mis en forme)", async () => {
    const tree = await createTestTree(userId);

    const response = await rename(tree.id, { slug: "Les Dupré de Lyon" });
    expect(response.status).toBe(200);

    const updated = await prisma.tree.findUnique({ where: { id: tree.id } });
    expect(updated?.slug).toBe("les-dupre-de-lyon");
    expect(updated?.name).toBe(tree.name);
  });

  it("refuse un slug déjà utilisé par un autre arbre", async () => {
    const tree = await createTestTree(userId);
    const other = await createTestTree(userId);

    const response = await rename(tree.id, { slug: other.slug });
    expect(response.status).toBe(409);
    const unchanged = await prisma.tree.findUnique({ where: { id: tree.id } });
    expect(unchanged?.slug).toBe(tree.slug);
  });

  it("accepte de garder son propre slug", async () => {
    const tree = await createTestTree(userId);
    const response = await rename(tree.id, { name: "Nouveau nom", slug: tree.slug });
    expect(response.status).toBe(200);
  });

  it("refuse un slug sans caractère utilisable", async () => {
    const tree = await createTestTree(userId);
    expect((await rename(tree.id, { slug: "---" })).status).toBe(400);
  });

  it("refuse un nom vide ou trop long", async () => {
    const tree = await createTestTree(userId);
    expect((await rename(tree.id, { name: "   " })).status).toBe(400);
    expect((await rename(tree.id, { name: "x".repeat(121) })).status).toBe(400);
    expect((await rename(tree.id, {})).status).toBe(400);
    expect((await rename(tree.id, { name: 42 })).status).toBe(400);
  });

  it("réserve le renommage aux administrateurs de l'arbre", async () => {
    const tree = await createTestTree(userId);
    const contributor = await createTestUser("contrib@example.com");
    await prisma.treeMember.create({
      data: { treeId: tree.id, userId: contributor.user.id, role: "CONTRIBUTOR" },
    });

    const response = await rename(tree.id, { name: "Piratage" }, contributor.token);
    expect(response.status).toBe(403);
    const unchanged = await prisma.tree.findUnique({ where: { id: tree.id } });
    expect(unchanged?.name).toBe(tree.name);
  });
});