import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/places/route";

function request(url: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("API v1 — places", () => {
  afterEach(async () => {
    await prisma.place.deleteMany();
    await prisma.tree.deleteMany();
  });

  it("crée un lieu dans un arbre", async () => {
    const tree = await prisma.tree.create({
      data: { name: "Famille Test", slug: `famille-test-${Date.now()}` },
    });

    const response = await POST(
      request("http://localhost/api/v1/places", {
        treeId: tree.id,
        name: "Paris",
        type: "CITY",
      }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as { place: { name: string; type: string } };
    expect(body.place.name).toBe("Paris");
    expect(body.place.type).toBe("CITY");
    expect(await prisma.place.count()).toBe(1);
  });

  it("crée un lieu hiérarchique (enfant avec parent)", async () => {
    const tree = await prisma.tree.create({
      data: { name: "Famille Test", slug: `famille-test-${Date.now()}` },
    });
    const region = await prisma.place.create({
      data: { treeId: tree.id, name: "Île-de-France", type: "REGION" },
    });

    const response = await POST(
      request("http://localhost/api/v1/places", {
        treeId: tree.id,
        name: "Paris",
        type: "CITY",
        parentPlaceId: region.id,
      }),
    );
    expect(response.status).toBe(201);

    const city = await prisma.place.findUnique({
      where: { id: (await response.json() as { place: { id: string } }).place.id },
    });
    expect(city?.parentPlaceId).toBe(region.id);
  });

  it("rejette un lieu sans nom ou type inconnu", async () => {
    const tree = await prisma.tree.create({
      data: { name: "Famille Test", slug: `famille-test-${Date.now()}` },
    });

    const noName = await POST(
      request("http://localhost/api/v1/places", {
        treeId: tree.id,
        name: "   ",
        type: "CITY",
      }),
    );
    expect(noName.status).toBe(400);

    const badType = await POST(
      request("http://localhost/api/v1/places", {
        treeId: tree.id,
        name: "Paris",
        type: "MUNICIPALITY",
      }),
    );
    expect(badType.status).toBe(400);
    expect(await prisma.place.count()).toBe(0);
  });

  it("rejette un parent hors arbre et un arbre inconnu", async () => {
    const tree = await prisma.tree.create({
      data: { name: "Famille Test", slug: `famille-test-${Date.now()}` },
    });
    const otherTree = await prisma.tree.create({
      data: { name: "Autre", slug: `autre-${Date.now()}` },
    });
    const otherPlace = await prisma.place.create({
      data: { treeId: otherTree.id, name: "Lyon", type: "CITY" },
    });

    const badParent = await POST(
      request("http://localhost/api/v1/places", {
        treeId: tree.id,
        name: "Paris",
        type: "CITY",
        parentPlaceId: otherPlace.id,
      }),
    );
    expect(badParent.status).toBe(400);

    const badTree = await POST(
      request("http://localhost/api/v1/places", {
        treeId: "inconnu",
        name: "Paris",
        type: "CITY",
      }),
    );
    expect(badTree.status).toBe(404);
  });

  it("liste les lieux d'un arbre", async () => {
    const tree = await prisma.tree.create({
      data: { name: "Famille Test", slug: `famille-test-${Date.now()}` },
    });
    await prisma.place.create({
      data: { treeId: tree.id, name: "Paris", type: "CITY" },
    });

    const response = await GET(
      new NextRequest("http://localhost/api/v1/places?treeId=" + tree.id),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { places: unknown[] };
    expect(body.places).toHaveLength(1);
  });
});