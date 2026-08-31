import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/trees/route";
import { GET as getTree } from "@/app/api/v1/trees/[id]/route";

function postRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/v1/trees", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("API v1 — trees", () => {
  afterEach(async () => {
    await prisma.tree.deleteMany();
  });

  it("liste les arbres existants", async () => {
    await prisma.tree.create({
      data: { name: "Famille Test", slug: "famille-test" },
    });

    const response = await GET();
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
});