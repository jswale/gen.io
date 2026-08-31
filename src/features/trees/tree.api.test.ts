import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/trees/route";
import {
  GET as getTree,
  DELETE as deleteTree,
  PATCH as restoreTree,
} from "@/app/api/v1/trees/[id]/route";

function postRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/v1/trees", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("API v1 — trees", () => {
  afterEach(async () => {
    await prisma.change.deleteMany();
    await prisma.tree.deleteMany();
  });

  it("liste les arbres existants", async () => {
    await prisma.tree.create({
      data: { name: "Famille Test", slug: "famille-test" },
    });

    const response = await GET(
      new NextRequest("http://localhost/api/v1/trees"),
    );
    expect(response.status).toBe(200);

    const body = (await response.json()) as { trees: { name: string }[] };
    expect(body.trees).toHaveLength(1);
    expect(body.trees[0].name).toBe("Famille Test");
  });

  it("crée un arbre valide avec un slug lisible", async () => {
    const response = await POST(postRequest({ name: "Famille Martin" }));
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      tree: { id: string; name: string; slug: string };
    };
    expect(body.tree.name).toBe("Famille Martin");
    expect(body.tree.slug).toBe("famille-martin");
    expect(await prisma.tree.count()).toBe(1);
  });

  it("enregistre un Change CREATE à la création", async () => {
    await POST(postRequest({ name: "Famille Martin" }));
    expect(await prisma.change.count()).toBe(1);
  });

  it("désambiguïse les slugs identiques (-2, -3)", async () => {
    await POST(postRequest({ name: "Famille Martin" }));

    const response = await POST(postRequest({ name: "Famille Martin" }));
    expect(response.status).toBe(201);
    const body = (await response.json()) as { tree: { slug: string } };
    expect(body.tree.slug).toBe("famille-martin-2");
  });

  it("rejette un arbre sans nom", async () => {
    const response = await POST(postRequest({ name: "   " }));
    expect(response.status).toBe(400);
    expect(await prisma.tree.count()).toBe(0);
  });

  it("renvoie 404 pour un arbre inconnu", async () => {
    const request = new NextRequest("http://localhost/api/v1/trees/inconnu");

    const response = await getTree(request, {
      params: Promise.resolve({ id: "inconnu" }),
    });
    expect(response.status).toBe(404);
  });

  it("supprime logiquement un arbre puis le restaure", async () => {
    const created = await POST(postRequest({ name: "Famille Martin" }));
    const tree = (await created.json()) as { tree: { id: string } };

    // soft delete
    const deleted = await deleteTree(
      new NextRequest("http://localhost/api/v1/trees/" + tree.tree.id),
      params(tree.tree.id),
    );
    expect(deleted.status).toBe(200);

    const inCorbeille = await prisma.tree.findUnique({
      where: { id: tree.tree.id },
    });
    expect(inCorbeille?.status).toBe("DELETED");
    expect(inCorbeille?.deletedAt).toBeTruthy();

    // l'arbre n'apparaît plus dans la liste active
    const activeList = await GET(
      new NextRequest("http://localhost/api/v1/trees"),
    );
    const activeBody = (await activeList.json()) as { trees: unknown[] };
    expect(activeBody.trees).toHaveLength(0);

    // il apparaît dans la corbeille
    const trashList = await GET(
      new NextRequest("http://localhost/api/v1/trees?deleted=1"),
    );
    const trashBody = (await trashList.json()) as {
      trees: { id: string; status: string }[];
    };
    expect(trashBody.trees).toHaveLength(1);
    expect(trashBody.trees[0].status).toBe("DELETED");

    // restauration
    const restored = await restoreTree(
      new NextRequest("http://localhost/api/v1/trees/" + tree.tree.id),
      params(tree.tree.id),
    );
    expect(restored.status).toBe(200);

    const active = await prisma.tree.findUnique({
      where: { id: tree.tree.id },
    });
    expect(active?.status).toBe("ACTIVE");
    expect(active?.deletedAt).toBeNull();

    // l'historique conserve les deux événements (DELETE puis RESTORE)
    const changes = await prisma.change.findMany({
      where: { objectType: "TREE", objectId: tree.tree.id },
      orderBy: { createdAt: "asc" },
    });
    expect(changes.map((c) => c.action)).toEqual(["CREATE", "DELETE", "RESTORE"]);
  });

  it("ne restaure pas un arbre déjà actif", async () => {
    const created = await POST(postRequest({ name: "Famille Martin" }));
    const tree = (await created.json()) as { tree: { id: string } };

    const restored = await restoreTree(
      new NextRequest("http://localhost/api/v1/trees/" + tree.tree.id),
      params(tree.tree.id),
    );
    expect(restored.status).toBe(400);
  });
});