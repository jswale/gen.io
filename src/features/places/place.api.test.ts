import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/places/route";
import {
  createTestTree,
  createTestUser,
  authedRequest,
  authedGet,
} from "@/test/auth-helper";

let token = "";
let userId = "";

describe("API v1 — places", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.place.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("crée un lieu dans un arbre", async () => {
    const tree = await createTestTree(userId);

    const response = await POST(
      authedRequest("http://localhost/api/v1/places", token, {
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
    const tree = await createTestTree(userId);
    const region = await prisma.place.create({
      data: { treeId: tree.id, name: "Île-de-France", type: "REGION" },
    });

    const response = await POST(
      authedRequest("http://localhost/api/v1/places", token, {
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
    const tree = await createTestTree(userId);

    const noName = await POST(
      authedRequest("http://localhost/api/v1/places", token, {
        treeId: tree.id,
        name: "   ",
        type: "CITY",
      }),
    );
    expect(noName.status).toBe(400);

    const badType = await POST(
      authedRequest("http://localhost/api/v1/places", token, {
        treeId: tree.id,
        name: "Paris",
        type: "MUNICIPALITY",
      }),
    );
    expect(badType.status).toBe(400);
    expect(await prisma.place.count()).toBe(0);
  });

  it("rejette un parent hors arbre et un arbre inconnu", async () => {
    const tree = await createTestTree(userId);
    const otherTree = await createTestTree(userId);
    const otherPlace = await prisma.place.create({
      data: { treeId: otherTree.id, name: "Lyon", type: "CITY" },
    });

    const badParent = await POST(
      authedRequest("http://localhost/api/v1/places", token, {
        treeId: tree.id,
        name: "Paris",
        type: "CITY",
        parentPlaceId: otherPlace.id,
      }),
    );
    expect(badParent.status).toBe(400);

    const badTree = await POST(
      authedRequest("http://localhost/api/v1/places", token, {
        treeId: "inconnu",
        name: "Paris",
        type: "CITY",
      }),
    );
    // le guard refuse l'accès avant la résolution de l'arbre
    expect(badTree.status).toBe(403);
  });

  it("liste les lieux d'un arbre", async () => {
    const tree = await createTestTree(userId);
    await prisma.place.create({
      data: { treeId: tree.id, name: "Paris", type: "CITY" },
    });

    const response = await GET(
      authedGet(`http://localhost/api/v1/places?treeId=${tree.id}`, token),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { places: unknown[] };
    expect(body.places).toHaveLength(1);
  });
});